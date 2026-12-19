import { ArrowDownLeft, ArrowUpRight, CalendarClock, ChevronDown, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { MoneyInput } from '../../../shared/ipc-contract';
import type { MoneyEntry, MoneyKind } from '../../../shared/types/Money';
import { setChoice, useChoice } from '../../app/devicePrefs';
import { formatShortDate } from '../../domain/dates';
import { CURRENCIES, CURRENCY_KEY, formatMoney, groupMoney, moneyPeople, moneyTotals, parseAmount, samePerson, type Currency } from '../../domain/money';
import { deadline } from '../../domain/tasks';
import { useMoney } from '../../hooks/useMoney';
import { askConfirm } from '../../app/confirmQueue';

const KINDS: { id: MoneyKind; label: string; hint: string }[] = [
  { id: 'take', label: 'To take', hint: 'They owe you' },
  { id: 'give', label: 'To give', hint: 'You owe them' },
];

/** Money to take and to give: two totals, a quick add row, and the list, open first. Kept in Money.md. */
export function MoneyPage({ today }: { today: string }) {
  const { entries, error, dismissError, create, update, toggle, remove } = useMoney();
  const currency = useChoice<Currency>(CURRENCY_KEY, CURRENCIES, '₹');
  const [person, setPerson] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [showSettled, setShowSettled] = useState(false);

  const people = moneyPeople(entries);
  // A filter for someone who is no longer in the list falls back to everyone.
  const filter = person && people.some((p) => samePerson(p, person)) ? person : '';
  const shown = filter ? entries.filter((e) => samePerson(e.person, filter)) : entries;
  const totals = moneyTotals(shown);
  const { open, settled } = groupMoney(shown);
  const fmt = (n: number) => formatMoney(n, currency);

  const confirmRemove = async (e: MoneyEntry) => {
    const what = e.kind === 'take' ? `${fmt(e.amount)} from ${e.person}` : `${fmt(e.amount)} to ${e.person}`;
    if (!(await askConfirm({ title: `Delete ${what}?`, message: 'This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
    if (editing === e.id) setEditing(null);
    await remove(e.id);
  };

  const row = (e: MoneyEntry) =>
    editing === e.id ? (
      <li key={e.id} className="money-row editing">
        <MoneyForm
          today={today}
          people={people}
          initial={e}
          submitLabel="Save"
          onSubmit={async (input) => {
            const saved = await update(e.id, input);
            if (saved) setEditing(null);
            return saved;
          }}
          onCancel={() => setEditing(null)}
        />
      </li>
    ) : (
      <MoneyRow key={e.id} entry={e} today={today} fmt={fmt} onToggle={() => void toggle(e.id)} onEdit={() => setEditing(e.id)} onRemove={() => void confirmRemove(e)} />
    );

  return (
    <div className="page money-page">
      <div className="money-main">
        <header className="money-hero">
          <div>
            <div className="eyebrow">Plan</div>
            <h1 className="page-title">Money</h1>
            <p className="money-sub">{summary(totals, fmt, filter)}</p>
          </div>
          <div className="segmented money-currency" role="radiogroup" aria-label="Currency">
            {CURRENCIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={currency === c} className={`seg-btn ${currency === c ? 'on' : ''}`} onClick={() => setChoice(CURRENCY_KEY, c)}>
                {c}
              </button>
            ))}
          </div>
        </header>

        <div className="money-totals" role="group" aria-label={filter ? `Totals with ${filter}` : 'Totals'}>
          <div className="money-total take">
            <span className="money-total-label">
              <ArrowDownLeft size={14} aria-hidden="true" /> To take
            </span>
            <span className="money-total-value">{fmt(totals.take)}</span>
          </div>
          <div className="money-total give">
            <span className="money-total-label">
              <ArrowUpRight size={14} aria-hidden="true" /> To give
            </span>
            <span className="money-total-value">{fmt(totals.give)}</span>
          </div>
          <div className={`money-total net ${totals.net > 0 ? 'take' : totals.net < 0 ? 'give' : ''}`}>
            <span className="money-total-label">Net</span>
            <span className="money-total-value">{totals.net > 0 ? `+${fmt(totals.net)}` : fmt(totals.net)}</span>
          </div>
        </div>

        <MoneyForm today={today} people={people} submitLabel="Add" onSubmit={create} />

        {error && (
          <div className="banner-error" role="alert">
            {error}{' '}
            <button className="link-btn" onClick={dismissError}>
              Dismiss
            </button>
          </div>
        )}

        {people.length > 1 && (
          <div className="money-filter">
            <label className="small muted" htmlFor="money-person">
              Show
            </label>
            <select id="money-person" className="filter-input" value={filter} onChange={(e) => setPerson(e.target.value)}>
              <option value="">Everyone</option>
              {people.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>
        )}

        <section className="task-section" aria-label="Open">
          <h2 className="task-section-title">
            Open <span className="task-count">{open.length || ''}</span>
          </h2>
          {open.length === 0 ? <p className="task-empty">{entries.length ? 'All settled. Nothing open.' : 'Nothing yet. Add who owes you, or whom you owe.'}</p> : <ul className="money-list">{open.map(row)}</ul>}
        </section>

        {settled.length > 0 && (
          <section className="task-section" aria-label="Settled">
            <button className="task-section-title task-done-toggle" aria-expanded={showSettled} onClick={() => setShowSettled((s) => !s)}>
              Settled <span className="task-count">{settled.length}</span>
              <ChevronDown size={16} className={showSettled ? 'flip' : ''} aria-hidden="true" />
            </button>
            {showSettled && <ul className="money-list">{settled.map(row)}</ul>}
          </section>
        )}
      </div>
    </div>
  );
}

function summary(t: { take: number; give: number; net: number }, fmt: (n: number) => string, who: string): string {
  if (!t.take && !t.give) return who ? `Nothing open with ${who}.` : 'Nothing open. A clear ledger.';
  const place = who ? ` with ${who}` : '';
  if (t.net > 0) return `You’re owed ${fmt(t.net)} more than you owe${place}.`;
  if (t.net < 0) return `You owe ${fmt(-t.net)} more than you’re owed${place}.`;
  return `What you owe and what you’re owed are even${place}.`;
}

/** "Due today", "Due Friday", "Due yesterday", "3 days late". */
function dueWords(due: { text: string; tone: string }): string {
  if (due.tone === 'overdue' && due.text !== 'Yesterday') return due.text;
  return `Due ${['Today', 'Tomorrow', 'Yesterday'].includes(due.text) ? due.text.toLowerCase() : due.text}`;
}

interface RowProps {
  entry: MoneyEntry;
  today: string;
  fmt: (n: number) => string;
  onToggle: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function MoneyRow({ entry: e, today, fmt, onToggle, onEdit, onRemove }: RowProps) {
  const due = e.dueDate && !e.settled ? deadline(e.dueDate, today) : null;
  const what = `${e.kind === 'take' ? 'from' : 'to'} ${e.person}, ${fmt(e.amount)}`;
  return (
    <li className={`money-row ${e.kind} ${e.settled ? 'settled' : ''}`}>
      <input type="checkbox" className="task-check" checked={e.settled} onChange={onToggle} aria-label={`${e.settled ? 'Open again' : 'Mark settled'}: ${what}`} />
      <div className="money-row-main">
        <span className="money-row-who">
          <span className={`money-kind ${e.kind}`}>{e.kind === 'take' ? <ArrowDownLeft size={12} aria-hidden="true" /> : <ArrowUpRight size={12} aria-hidden="true" />}</span>
          <span className="money-person">{e.person}</span>
          <span className="money-kind-word">{e.kind === 'take' ? 'owes you' : 'you owe'}</span>
        </span>
        {e.note && <span className="money-note">{e.note}</span>}
        <span className="task-chips">
          <span className="task-chip">{e.date === today ? 'Today' : formatShortDate(e.date)}</span>
          {due && (
            <span className={`task-chip due-${due.tone}`}>
              <CalendarClock size={12} aria-hidden="true" />
              {dueWords(due)}
            </span>
          )}
          {e.settled && e.settledDate && <span className="task-chip">Settled {e.settledDate === today ? 'today' : formatShortDate(e.settledDate)}</span>}
        </span>
      </div>
      <span className={`money-amount ${e.kind}`}>{fmt(e.amount)}</span>
      <div className="money-row-actions">
        <button type="button" className="icon-btn small" onClick={onEdit} aria-label={`Edit ${what}`} title="Edit">
          <Pencil size={14} aria-hidden="true" />
        </button>
        <button type="button" className="icon-btn small" onClick={onRemove} aria-label={`Delete ${what}`} title="Delete">
          <Trash2 size={14} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}

interface FormProps {
  today: string;
  people: string[];
  initial?: MoneyEntry;
  submitLabel: string;
  onSubmit: (input: MoneyInput) => Promise<boolean>;
  onCancel?: () => void;
}

/** The quick add row, and the same fields when an entry is edited in place. */
function MoneyForm({ today, people, initial, submitLabel, onSubmit, onCancel }: FormProps) {
  const [kind, setKind] = useState<MoneyKind>(initial?.kind ?? 'take');
  const [person, setPerson] = useState(initial?.person ?? '');
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [date, setDate] = useState(initial?.date ?? today);
  const [dueDate, setDueDate] = useState(initial?.dueDate ?? '');
  const id = initial ? `money-edit-${initial.id}` : 'money-new';
  const value = parseAmount(amount);
  const ready = person.trim() !== '' && value !== null && date !== '';

  async function submit() {
    if (!ready || value === null) return;
    const ok = await onSubmit({ kind, person, amount: value, note, date, dueDate: dueDate || undefined });
    if (ok && !initial) {
      setPerson('');
      setAmount('');
      setNote('');
      setDueDate('');
      setDate(today);
    }
  }

  return (
    <form
      className={`money-composer ${initial ? 'inline' : ''}`}
      aria-label={initial ? `Edit entry with ${initial.person}` : 'Add money to take or give'}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
    >
      <div className="money-composer-row">
        <div className="segmented money-kind-pick" role="group" aria-label="Take or give">
          {KINDS.map((k) => (
            <button key={k.id} type="button" className={`seg-btn ${kind === k.id ? `on ${k.id}` : ''}`} aria-pressed={kind === k.id} title={k.hint} onClick={() => setKind(k.id)}>
              {k.label}
            </button>
          ))}
        </div>
        <input className="filter-input money-person-input" placeholder={kind === 'take' ? 'Who owes you?' : 'Whom do you owe?'} aria-label="Person" list={`${id}-people`} value={person} onChange={(e) => setPerson(e.target.value)} autoFocus={Boolean(initial)} />
        <datalist id={`${id}-people`}>
          {people.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <input className="filter-input money-amount-input" placeholder="Amount" aria-label="Amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={amount !== '' && value === null} />
      </div>
      <div className="money-composer-row">
        <input className="filter-input grow" placeholder="What for? (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
        <label className="money-date">
          <span className="micro muted">Date</span>
          <input className="filter-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="money-date">
          <span className="micro muted">Due (optional)</span>
          <input className="filter-input" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </label>
        <div className="money-composer-buttons">
          {onCancel && (
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
          )}
          <button className="btn btn-primary" type="submit" disabled={!ready}>
            {!initial && <Plus size={16} aria-hidden="true" />}
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
