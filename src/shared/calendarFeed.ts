import type { PlanEvent } from './types/Planner';
import type { Task } from './types/Task';

/*
 * Paroh's plans as an iCalendar file, so Ubuntu's own calendar (the clock menu in the top bar, GNOME
 * Calendar, Evolution) can show them. Read only: Paroh writes the file, other apps read it. Tasks with a
 * date go in as to-dos for the apps that show them.
 */

const pad = (n: number) => String(n).padStart(2, '0');
const day = (date: string) => date.replace(/-/g, '');
function nextDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}`;
}
function stamp(now: Date): string {
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
}

/** Text as iCalendar wants it: backslash, semicolon, comma and newline escaped. */
export function icsText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** Lines longer than 75 bytes are folded onto the next line, which starts with a space. */
export function foldLine(line: string): string {
  const out: string[] = [];
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    if (bytes + size > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      bytes = 0;
    }
    cur += ch;
    bytes += size;
  }
  out.push(cur);
  return out.join('\r\n ');
}

export function calendarFeed(events: readonly PlanEvent[], tasks: readonly Task[], now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Paroh//Plans//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:Paroh'];
  const dtstamp = stamp(now);
  for (const e of events) {
    lines.push('BEGIN:VEVENT', `UID:${e.id}@paroh`, `DTSTAMP:${dtstamp}`, `SUMMARY:${icsText(e.title)}`);
    if (e.time && !e.end) {
      // A plan at a time: local ("floating") time, an hour long.
      lines.push(`DTSTART:${day(e.start)}T${e.time.replace(':', '')}00`, 'DURATION:PT1H');
    } else {
      lines.push(`DTSTART;VALUE=DATE:${day(e.start)}`, `DTEND;VALUE=DATE:${nextDay(e.end ?? e.start)}`);
    }
    if (e.notes) lines.push(`DESCRIPTION:${icsText(e.notes)}`);
    lines.push(`CATEGORIES:${icsText(e.area)}`, 'END:VEVENT');
  }
  for (const t of tasks) {
    if (!t.dueDate || t.done) continue;
    lines.push('BEGIN:VTODO', `UID:task-${t.id}@paroh`, `DTSTAMP:${dtstamp}`, `SUMMARY:${icsText(t.text)}`, `DUE;VALUE=DATE:${day(t.dueDate)}`, 'STATUS:NEEDS-ACTION', 'END:VTODO');
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/**
 * The Evolution data source that tells Ubuntu's calendar to read Paroh's file. It goes in
 * `~/.config/evolution/sources/`; the calendar service notices it there.
 */
export function evolutionSource(icsPath: string): string {
  return ['[Data Source]', 'DisplayName=Paroh', 'Enabled=true', 'Parent=local-stub', '', '[Calendar]', 'BackendName=local', 'Color=#2f4b6e', 'Selected=true', '', '[Local Backend]', `CustomFile=${icsPath}`, 'WritingEnabled=false', ''].join('\n');
}

export const EVOLUTION_SOURCE_FILE = 'paroh-calendar.source';
