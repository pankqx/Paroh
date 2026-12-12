import type { NoteListItem } from '../../../shared/types/Note';

/** Small text helpers for the Notepad's list and header. */
export function noteLabel(title: string, text: string): string {
  if (title.trim()) return title.trim();
  const first = text.split('\n').find((l) => l.trim()) ?? '';
  const clean = first.replace(/^(\d+\.|•|\[[ x]\])\s*/, '').trim();
  const words = clean.split(/\s+/);
  return (words.length > 7 ? `${words.slice(0, 7).join(' ')}…` : clean) || 'Untitled note';
}

/** The preview line under a card's title: the text after whatever became the label. */
export function snippet(n: NoteListItem): string {
  const lines = n.text.split('\n').filter((l) => l.trim());
  const rest = n.title.trim() ? lines : lines.slice(1);
  const s = rest.join(' · ');
  return s.length > 110 ? `${s.slice(0, 110).trimEnd()}…` : s;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Today: the time. This year: the day and month. Older: the date with the year. */
export function listTime(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (d.toDateString() === now.toDateString()) return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return d.getFullYear() === now.getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

/** "Voice note · 9 Dec · 21:41" */
export function noteMeta(createdAt: string, spokenSeconds: number): string {
  const d = new Date(createdAt);
  const when = Number.isNaN(d.getTime()) ? '' : `${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  const kind = spokenSeconds > 0 ? `Voice note · ${clock(spokenSeconds)} spoken` : 'Typed note';
  return when ? `${kind} · ${when}` : kind;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
}

export function agoShort(iso: string, now = Date.now()): string {
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (!Number.isFinite(s) || s < 10) return 'just now';
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return listTime(iso);
}
