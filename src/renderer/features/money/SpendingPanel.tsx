import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PAID_WITH, type PaidWith, type SpendEntry, type SpendInput } from '../../../shared/types/Spending';
import { askConfirm } from '../../app/confirmQueue';
import { addDays, formatLongDate } from '../../domain/dates';
import { parseAmount } from '../../domain/money';
import { budgetState, categoryBreakdown, monthLabel, monthOf, shiftMonth, spendingCategories, spendingDays, spentIn } from '../../domain/spending';
import type { useSpending } from '../../hooks/useSpending';

/* Each category bar takes one of the tool tints in turn, so the breakdown follows the theme. */
const BAR_TINTS = ['money', 'today', 'journal', 'audio', 'habits', 'lookback', 'pages', 'planner', 'notepad', 'library'];

interface Props {
  today: string;
  spending: ReturnType<typeof useSpending>;
  fmt: (n: number) => string;
}

/** What you spent: the month's total against last month and the budget, where it went, and the list by day. */
export function SpendingPanel({ today, spending, fmt }: Props) {
  const { entries, budget, error, dismissError, create, update, remove, setBudget } = spending;
  const [month, setMonth] = useState(monthOf(today));
  const [editing, setEditing] = useState<string | null>(null);
  const [budgetOpen, setBudgetOpen] = useState(false);

  const total = spentIn(entries, month);
  const previous = spentIn(entries, shiftMonth(month, -1));
  const breakdown = categoryBreakdown(entries, month);
  const days = spendingDays(entries, month);
  const categories = spendingCategories(entries);
  const thisMonth = monthOf(today);
  const name = monthLabel(month);
  const lastName = monthLabel(shiftMonth(month, -1)).split(' ')[0];

  const confirmRemove = async (e: SpendEntry) => {
    if (!(await askConfirm({ title: `Delete ${fmt(e.amount)} on ${e.category}?`, message: 'This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
    if (editing === e.id) setEditing(null);
    await remove(e.id);
  };

  return (
    <>
      <div className="spend-month" role="group" aria-label="Month">
        <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month" title="Previous month">
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <h2 className="spend-month-name" aria-live="polite">
          {name}
        </h2>
        <button type="button" className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month" title="Next month">
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        {month !== thisMonth && (
          <button type="button" className="link-btn" onClick={() => setMonth(thisMonth)}>
            Back to this month
          </button>
        )}
      </div>

      <div className="money-totals spend-totals" role="group" aria-label={`Totals for ${name}`}>
        <div className="money-total">
          <span className="money-total-label">Spent</span>
          <span className="money-total-value">{fmt(total)}</span>
          {(total > 0 || previous > 0) && <span className="spend-compare">{compareWords(total, previous, lastName, fmt)}</span>}
        </div>
        <BudgetCard total={total} budget={budget} fmt={fmt} open={budgetOpen} onOpen={setBudgetOpen} onSave={setBudget} />
      </div>

      <SpendForm today={today} categories={categories} submitLabel="Add" onSubmit={create} />

      {error && (
        <div className="banner-error" role="alert">
          {error}{' '}
          <button className="link-btn" onClick={dismissError}>
            Dismiss
          </button>
        </div>
      )}

      {breakdown.length > 0 && (
        <section className="task-section" aria-label={`Where it went in ${name}`}>
          <h2 className="task-section-title">Where it went</h2>
          <ul className="spend-bars">
            {breakdown.map((c, i) => (
              <li key={c.category} className="spend-bar-row">
                <span className="spend-bar-name">{c.category}</span>
                <span className="spend-bar-track" aria-hidden="true">
                  <span className="spend-bar-fill" style={{ width: `${Math.max(2, c.share * 100)}%`, background: `var(--tint-${BAR_TINTS[i % BAR_TINTS.length]})` }} />
                </span>
                <span className="spend-bar-amount">
                  {fmt(c.total)} <span className="muted">· {Math.round(c.share * 100)}%</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="task-section" aria-label={`Spends in ${name}`}>
        <h2 className="task-section-title">
          Spends <span className="task-count">{days.reduce((n, d) => n + d.entries.length, 0) || ''}</span>
        </h2>
        {days.length === 0 ? (
          <p className="task-empty">{month === thisMonth ? 'Nothing spent this month yet. Add what you spend above, and press Enter to save.' : `Nothing written for ${name}.`}</p>
        ) : (
          days.map((d) => (
            <div key={d.date} className="spend-day">
              <h3 className="spend-day-head">
                <span>{dayWords(d.date, today)}</span>
                <span className="spend-day-total">{fmt(d.total)}</span>
              </h3>
              <ul className="money-list">
                {d.entries.map((e) =>
                  editing === e.id ? (
                    <li key={e.id} className="money-row editing">
                      <SpendForm
                        today={today}
                        categories={categories}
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
                    <li key={e.id} className="money-row spend">
                      <div className="money-row-main">
                        <span className="money-row-who">
                          <span className="money-person">{e.category}</span>
                          {e.paidWith && <span className="task-chip">{e.paidWith}</span>}
                        </span>
                        {e.note && <span className="money-note">{e.note}</span>}
                      </div>
                      <span className="money-amount">{fmt(e.amount)}</span>
                      <div className="money-row-actions">
                        <button type="button" className="icon-btn small" onClick={() => setEditing(e.id)} aria-label={`Edit ${e.category}, ${fmt(e.amount)}`} title="Edit">
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button type="button" className="icon-btn small" onClick={() => void confirmRemove(e)} aria-label={`Delete ${e.category}, ${fmt(e.amount)}`} title="Delete">
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))
        )}
      </section>
    </>
  );
}

/** "₹300 more than November", "₹50 less than November", "Same as November". */
function compareWords(total: number, previous: number, lastMonth: string, fmt: (n: number) => string): string {
  if (!previous) return `Nothing written in ${lastMonth} to compare`;
  const diff = Math.round((total - previous) * 100) / 100;
  if (diff > 0) return `${fmt(diff)} more than ${lastMonth}`;
  if (diff < 0) return `${fmt(-diff)} less than ${lastMonth}`;
  return `Same as ${lastMonth}`;
}

function dayWords(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  return formatLongDate(date);
}

interface BudgetProps {
  total: number;
  budget?: number;
  fmt: (n: number) => string;
  open: boolean;
  onOpen: (open: boolean) => void;
  onSave: (amount: number | null) => Promise<boolean>;
}

/** The monthly budget: a bar with what is left or how far over, and a small box to set or clear it. */
function BudgetCard({ total, budget, fmt, open, onOpen, onSave }: BudgetProps) {
  const [text, setText] = useState(budget ? String(budget) : '');
  const value = parseAmount(text);
  const state = budget ? budgetState(total, budget) : null;

  const save = async (amount: number | null) => {
    if (await onSave(amount)) onOpen(false);
  };
  // Start from the saved budget each time the box opens.
  const edit = () => {
    setText(budget ? String(budget) : '');
    onOpen(true);
  };

  if (open) {
    return (
      <form
        className="money-total spend-budget"
        aria-label="Monthly budget"
        onSubmit={(e) => {
          e.preventDefault();
          if (value !== null) void save(value);
        }}
        onKeyDown={(e) => e.key === 'Escape' && onOpen(false)}
      >
        <label className="money-total-label" htmlFor="spend-budget-input">
          Monthly budget
        </label>
        <input id="spend-budget-input" className="filter-input" inputMode="decimal" placeholder="Like 15000" value={text} onChange={(e) => setText(e.target.value)} aria-invalid={text !== '' && value === null} autoFocus />
        <div className="spend-budget-buttons">
          {budget && (
            <button type="button" className="btn" onClick={() => void save(null)}>
              Clear
            </button>
          )}
          <button type="button" className="btn" onClick={() => onOpen(false)}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={value === null}>
            Save
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className={`money-total spend-budget ${state?.over ? 'over' : ''}`}>
      <span className="money-total-label">Budget</span>
      {state && budget ? (
        <>
          <span className="money-total-value">{state.over ? `${fmt(state.over)} over` : `${fmt(state.left)} left`}</span>
          <div className="progress" role="progressbar" aria-label="Budget used" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(state.share * 100)} aria-valuetext={`${fmt(total)} of ${fmt(budget)}`}>
            <div className="progress-fill" style={{ width: `${state.share * 100}%` }} />
          </div>
          <button type="button" className="link-btn" onClick={edit}>
            {fmt(budget)} a month · Change
          </button>
        </>
      ) : (
        <>
          <span className="spend-compare">Set a limit for the month and see what’s left.</span>
          <button type="button" className="link-btn" onClick={edit}>
            Set a budget
          </button>
        </>
      )}
    </div>
  );
}

interface FormProps {
  today: string;
  categories: string[];
  initial?: SpendEntry;
  submitLabel: string;
  onSubmit: (input: SpendInput) => Promise<boolean>;
  onCancel?: () => void;
}

/** The quick add row (Enter saves), and the same fields when a spend is edited in place. */
function SpendForm({ today, categories, initial, submitLabel, onSubmit, onCancel }: FormProps) {
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '');
  const [category, setCategory] = useState(initial?.category ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [date, setDate] = useState(initial?.date ?? today);
  const [paidWith, setPaidWith] = useState<PaidWith | ''>(initial?.paidWith ?? '');
  const id = initial ? `spend-edit-${initial.id}` : 'spend-new';
  const value = parseAmount(amount);
  const ready = value !== null && category.trim() !== '' && date !== '';

  async function submit() {
    if (!ready || value === null) return;
    const ok = await onSubmit({ amount: value, category: category.trim(), note, date, ...(paidWith ? { paidWith } : {}) });
    // Keep the date and how it was paid: several spends in a row are often from the same day and wallet.
    if (ok && !initial) {
      setAmount('');
      setCategory('');
      setNote('');
    }
  }

  return (
    <form
      className={`money-composer ${initial ? 'inline' : ''}`}
      aria-label={initial ? `Edit spend on ${initial.category}` : 'Add a spend'}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel?.()}
    >
      <div className="money-composer-row">
        <input className="filter-input money-amount-input" placeholder="Amount" aria-label="Amount spent" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={amount !== '' && value === null} autoFocus={Boolean(initial)} />
        <input className="filter-input money-person-input" placeholder="On what? Food, Travel…" aria-label="Category" list={`${id}-categories`} value={category} onChange={(e) => setCategory(e.target.value)} />
        <datalist id={`${id}-categories`}>
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <input className="filter-input grow" placeholder="Note (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="money-composer-row">
        <label className="money-date">
          <span className="micro muted">Date</span>
          <input className="filter-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <label className="money-date">
          <span className="micro muted">Paid with</span>
          <select className="filter-input" value={paidWith} onChange={(e) => setPaidWith(e.target.value as PaidWith | '')}>
            <option value="">Not saying</option>
            {PAID_WITH.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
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
