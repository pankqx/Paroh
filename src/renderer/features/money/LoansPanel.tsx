import { AlertTriangle, CalendarClock, Check, ChevronDown, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import type { InterestType, Loan, LoanInput, LoanPaymentInput } from '../../../shared/types/Loan';
import { askConfirm } from '../../app/confirmQueue';
import { formatShortDate, fromEntryDate } from '../../domain/dates';
import { chargesTotal, dateInMonth, loanPlan, loanStatus, monthIndex, workedOutEmi } from '../../domain/loans';
import { parseAmount } from '../../domain/money';
import type { useLoans } from '../../hooks/useLoans';

interface Props {
  today: string;
  loans: ReturnType<typeof useLoans>;
  fmt: (n: number) => string;
}

/** Loans: what each costs, what is left, when the next EMI is due, and the month-by-month schedule. Kept in Loans.md. */
export function LoansPanel({ today, loans: hook, fmt }: Props) {
  const { loans, error, dismissError, create } = hook;
  const [adding, setAdding] = useState(false);
  const [showClosed, setShowClosed] = useState(false);
  const running = loans.filter((l) => !l.closed);
  const closed = loans.filter((l) => l.closed);

  return (
    <>
      {error && (
        <div className="banner-error" role="alert">
          {error}{' '}
          <button className="link-btn" onClick={dismissError}>
            Dismiss
          </button>
        </div>
      )}

      {adding ? (
        <LoanForm
          today={today}
          fmt={fmt}
          submitLabel="Add loan"
          onSubmit={async (input) => {
            const saved = await create(input);
            if (saved) setAdding(false);
            return saved;
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <button type="button" className="btn btn-primary loan-add" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" /> Add a loan
        </button>
      )}

      <section className="task-section" aria-label="Running loans">
        <h2 className="task-section-title">
          Running <span className="task-count">{running.length || ''}</span>
        </h2>
        {running.length === 0 ? (
          <p className="task-empty">{loans.length ? 'No running loans. Well done.' : 'No loans yet. Add one to see its EMI, its real cost and what is left to pay.'}</p>
        ) : (
          <ul className="loan-list">
            {running.map((l) => (
              <LoanCard key={l.id} loan={l} today={today} fmt={fmt} hook={hook} />
            ))}
          </ul>
        )}
      </section>

      {closed.length > 0 && (
        <section className="task-section" aria-label="Closed loans">
          <button className="task-section-title task-done-toggle" aria-expanded={showClosed} onClick={() => setShowClosed((s) => !s)}>
            Closed <span className="task-count">{closed.length}</span>
            <ChevronDown size={16} className={showClosed ? 'flip' : ''} aria-hidden="true" />
          </button>
          {showClosed && (
            <ul className="loan-list">
              {closed.map((l) => (
                <LoanCard key={l.id} loan={l} today={today} fmt={fmt} hook={hook} />
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}

/** 1 → "1st", 22 → "22nd". */
function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

const percent = (n: number) => `${Math.round(n * 100) / 100}%`;

interface CardProps {
  loan: Loan;
  today: string;
  fmt: (n: number) => string;
  hook: ReturnType<typeof useLoans>;
}

function LoanCard({ loan, today, fmt, hook }: CardProps) {
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const plan = loanPlan(loan);
  const status = loanStatus(loan, today);
  const emiDay = Number(loan.firstEmiDate.slice(8, 10));
  const detailsId = `loan-details-${loan.id}`;

  if (editing) {
    return (
      <li className="loan-card editing">
        <LoanForm
          today={today}
          fmt={fmt}
          initial={loan}
          submitLabel="Save"
          onSubmit={async (input) => {
            const saved = await hook.update(loan.id, input);
            if (saved) setEditing(false);
            return saved;
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

  const confirmRemove = async () => {
    if (!(await askConfirm({ title: `Delete ${loan.name}?`, message: 'Its payments go too. This can’t be undone.', confirmLabel: 'Delete', danger: true }))) return;
    await hook.remove(loan.id);
  };
  const confirmRemovePayment = async (id: string, amount: number, date: string) => {
    if (!(await askConfirm({ title: `Delete the ${fmt(amount)} payment of ${formatShortDate(date)}?`, message: 'The balance is worked out again without it.', confirmLabel: 'Delete', danger: true }))) return;
    await hook.removePayment(loan.id, id);
  };

  const facts: [string, string][] = [
    ['Borrowed', fmt(loan.principal)],
    ['Charges', loan.charges.length ? fmt(plan.charges) : 'None'],
    ['You received', fmt(plan.received)],
    ['Total interest', fmt(plan.totalInterest)],
    ['Total you’ll pay', fmt(plan.totalPayable)],
    ['Cost of the loan', fmt(plan.costOfLoan)],
    ['Real yearly rate after charges', percent(plan.realRate)],
    ['Paid so far', fmt(status.paidSoFar)],
    ['Principal left', fmt(status.balance)],
    ['Still to pay', fmt(status.stillToPay)],
  ];

  return (
    <li className={`loan-card ${loan.closed ? 'closed' : ''}`}>
      <div className="loan-head">
        <div className="loan-title">
          <h3 className="loan-name">{loan.name}</h3>
          <span className="loan-sub">{[loan.lender, `${percent(loan.rate)} ${loan.interestType === 'flat' ? 'flat' : 'reducing'}`, `${loan.months} months`].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="loan-emi">
          <span className="money-total-label">EMI</span>
          <span className="loan-emi-value">{fmt(status.emi)}</span>
          <span className="micro muted">on the {ordinal(emiDay)}</span>
        </div>
      </div>

      <span className="task-chips">
        {loan.closed && <span className="task-chip">Closed {loan.closedDate ? formatShortDate(loan.closedDate) : ''}</span>}
        {!loan.closed && status.done && (
          <span className="task-chip due-today">
            <Check size={12} aria-hidden="true" /> Paid off
          </span>
        )}
        {status.nextDue && (
          <span className={`task-chip ${status.overdue ? 'due-overdue' : status.nextDue === today ? 'due-today' : ''}`}>
            {status.overdue ? <AlertTriangle size={12} aria-hidden="true" /> : <CalendarClock size={12} aria-hidden="true" />}
            {status.overdue ? `Overdue since ${formatShortDate(status.nextDue)}` : `Next EMI ${status.nextDue === today ? 'today' : formatShortDate(status.nextDue)}`}
          </span>
        )}
        {!status.done && <span className="task-chip">{status.emisLeft === 1 ? '1 EMI left' : `${status.emisLeft} EMIs left`}</span>}
        {status.neverEnds && (
          <span className="task-chip due-overdue">
            <AlertTriangle size={12} aria-hidden="true" /> The EMI doesn’t cover the interest
          </span>
        )}
      </span>

      <div>
        <div className="progress" role="progressbar" aria-label={`${loan.name} paid back`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(status.progress * 100)} aria-valuetext={`${Math.round(status.progress * 100)}% of the amount borrowed paid back`}>
          <div className="progress-fill" style={{ width: `${status.progress * 100}%` }} />
        </div>
        <span className="micro muted">{Math.round(status.progress * 100)}% of the amount borrowed paid back</span>
      </div>

      <dl className="loan-facts">
        {facts.map(([label, value]) => (
          <div key={label} className="loan-fact">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>

      {paying && (
        <PaymentForm
          today={today}
          suggested={status.nextPayment || status.emi}
          onSubmit={async (input) => {
            const saved = await hook.addPayment(loan.id, input);
            if (saved) setPaying(false);
            return saved;
          }}
          onCancel={() => setPaying(false)}
        />
      )}

      <div className="loan-actions">
        {status.dueNow && !paying && (
          // When the EMI can't finish the loan there is no next instalment worked out, so the EMI itself is paid.
          <button type="button" className="btn btn-primary" onClick={() => void hook.addPayment(loan.id, { date: today, amount: status.nextPayment || status.emi })}>
            <Check size={16} aria-hidden="true" /> Paid this month’s EMI
          </button>
        )}
        {!loan.closed && !paying && (
          <button type="button" className="btn" onClick={() => setPaying(true)}>
            <Plus size={16} aria-hidden="true" /> Add a payment
          </button>
        )}
        <button type="button" className="btn" aria-expanded={showDetails} aria-controls={detailsId} onClick={() => setShowDetails((s) => !s)}>
          Schedule
          <ChevronDown size={16} className={showDetails ? 'flip' : ''} aria-hidden="true" />
        </button>
        <span className="loan-actions-end">
          {(loan.closed || status.done) && (
            <button type="button" className="btn" onClick={() => void hook.setClosed(loan.id, !loan.closed)}>
              {loan.closed ? 'Open again' : 'Close loan'}
            </button>
          )}
          <button type="button" className="icon-btn small" onClick={() => setEditing(true)} aria-label={`Edit ${loan.name}`} title="Edit">
            <Pencil size={14} aria-hidden="true" />
          </button>
          <button type="button" className="icon-btn small" onClick={() => void confirmRemove()} aria-label={`Delete ${loan.name}`} title="Delete">
            <Trash2 size={14} aria-hidden="true" />
          </button>
        </span>
      </div>

      {showDetails && (
        <div id={detailsId} className="loan-details">
          {loan.charges.length > 0 && (
            <p className="loan-note">
              Charges taken out: {loan.charges.map((c) => `${c.label} ${fmt(c.amount)}`).join(', ')}. Total {fmt(chargesTotal(loan))}.
            </p>
          )}
          {loan.note && <p className="loan-note">{loan.note}</p>}
          {loan.payments.length > 0 && (
            <>
              <h4 className="loan-details-title">Payments</h4>
              <ul className="loan-payments">
                {[...loan.payments].reverse().map((p) => (
                  <li key={p.id} className="loan-payment">
                    <span>{formatShortDate(p.date)}</span>
                    <span className="loan-payment-amount">{fmt(p.amount)}</span>
                    {p.note && <span className="muted">{p.note}</span>}
                    <button type="button" className="icon-btn small" onClick={() => void confirmRemovePayment(p.id, p.amount, p.date)} aria-label={`Delete payment of ${fmt(p.amount)} on ${formatShortDate(p.date)}`} title="Delete payment">
                      <X size={14} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <h4 className="loan-details-title">Month by month</h4>
          <div className="loan-table-wrap" tabIndex={0} role="region" aria-label={`${loan.name} schedule`}>
            <table className="loan-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">Date</th>
                  <th scope="col">Payment</th>
                  <th scope="col">Interest</th>
                  <th scope="col">Principal</th>
                  <th scope="col">Balance</th>
                  <th scope="col">
                    <span className="visually-hidden">Status</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {status.schedule.map((r) => (
                  <tr key={`${r.n}-${r.date}`} className={r.paid ? 'paid' : ''}>
                    <td>{r.n}</td>
                    <td>{formatShortDate(r.date)}</td>
                    <td>{fmt(r.payment)}</td>
                    <td>{fmt(r.interest)}</td>
                    <td>{fmt(r.principal)}</td>
                    <td>{fmt(r.balance)}</td>
                    <td>{r.paid ? 'Paid' : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </li>
  );
}

interface PaymentProps {
  today: string;
  suggested: number;
  onSubmit: (input: LoanPaymentInput) => Promise<boolean>;
  onCancel: () => void;
}

/** Records a payment: an EMI on another day, a part payment, or a prepayment bigger than the EMI. */
function PaymentForm({ today, suggested, onSubmit, onCancel }: PaymentProps) {
  const [amount, setAmount] = useState(suggested ? String(suggested) : '');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const value = parseAmount(amount);
  return (
    <form
      className="money-composer inline loan-payment-form"
      aria-label="Add a payment"
      onSubmit={(e) => {
        e.preventDefault();
        if (value !== null) void onSubmit({ date, amount: value, note });
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div className="money-composer-row">
        <label className="money-date">
          <span className="micro muted">Amount paid</span>
          <input className="filter-input money-amount-input" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={amount !== '' && value === null} autoFocus />
        </label>
        <label className="money-date">
          <span className="micro muted">Date</span>
          <input className="filter-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <input className="filter-input grow" placeholder="Note, like Prepayment (optional)" aria-label="Payment note" value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="money-composer-buttons">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={value === null || !date}>
            Save payment
          </button>
        </div>
      </div>
      <p className="micro muted loan-hint">Pay more than the EMI to prepay: the extra comes off what you owe, so the loan ends sooner.</p>
    </form>
  );
}

interface ChargeDraft {
  label: string;
  amount: string;
}

interface FormProps {
  today: string;
  fmt: (n: number) => string;
  initial?: Loan;
  submitLabel: string;
  onSubmit: (input: LoanInput) => Promise<boolean>;
  onCancel: () => void;
}

/** "EMIs on the 5th of each month, the last in Dec 2027." */
function scheduleWords(startDate: string, firstEmi: string, months: number): string {
  if (!firstEmi) return '';
  if (startDate && firstEmi < startDate) return 'The first EMI is before the day you took the loan.';
  const day = Number(firstEmi.slice(8, 10)) || 1;
  const days = `EMIs on the ${ordinal(day)} of each month`;
  if (!Number.isInteger(months) || months < 1) return `${days}.`;
  const last = dateInMonth(monthIndex(firstEmi) + months - 1, day);
  return `${days}, the last in ${fromEntryDate(last).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })}.`;
}

const MAX_RATE = 100;
const MAX_MONTHS = 600;
const MAX_AMOUNT = 1e12;

/** The same date in the next month, inside that month. */
const nextMonth = (date: string) => dateInMonth(monthIndex(date) + 1, Number(date.slice(8, 10)) || 1);

/** Adding or editing a loan, with the EMI, the money received and the real rate worked out as you type. */
function LoanForm({ today, fmt, initial, submitLabel, onSubmit, onCancel }: FormProps) {
  const [name, setName] = useState(initial?.name ?? '');
  const [lender, setLender] = useState(initial?.lender ?? '');
  const [principal, setPrincipal] = useState(initial ? String(initial.principal) : '');
  const [charges, setCharges] = useState<ChargeDraft[]>(initial?.charges.length ? initial.charges.map((c) => ({ label: c.label, amount: String(c.amount) })) : [{ label: 'Processing fee', amount: '' }]);
  const [rate, setRate] = useState(initial ? String(initial.rate) : '');
  const [type, setType] = useState<InterestType>(initial?.interestType ?? 'reducing');
  const [months, setMonths] = useState(initial ? String(initial.months) : '');
  const [startDate, setStartDate] = useState(initial?.startDate ?? today);
  const [firstEmi, setFirstEmi] = useState(initial?.firstEmiDate ?? nextMonth(today));
  const [firstEmiTouched, setFirstEmiTouched] = useState(Boolean(initial));
  const [emi, setEmi] = useState(initial?.emiOverride ? String(initial.emiOverride) : '');
  const [note, setNote] = useState(initial?.note ?? '');
  const id = initial ? `loan-edit-${initial.id}` : 'loan-new';

  const p = parseAmount(principal);
  const r = rate.trim() === '' ? null : Number(rate.replace(/[%\s]/g, ''));
  const n = Number(months);
  const emiValue = emi.trim() ? parseAmount(emi) : null;
  const filledCharges = charges.filter((c) => c.amount.trim() !== '').map((c) => ({ label: c.label.trim() || 'Charges', amount: parseAmount(c.amount) }));
  const chargesOk = filledCharges.every((c) => c.amount !== null);
  // The same limits the store checks (LoanStore), so the live preview never works out a 99999-month loan into ₹NaN.
  const rateOk = r !== null && Number.isFinite(r) && r >= 0 && r <= MAX_RATE;
  const monthsOk = Number.isInteger(n) && n >= 1 && n <= MAX_MONTHS;
  const ready = name.trim() !== '' && p !== null && p < MAX_AMOUNT && rateOk && monthsOk && chargesOk && startDate !== '' && firstEmi !== '' && (emi.trim() === '' || emiValue !== null);

  const input: LoanInput | null = ready
    ? { name: name.trim(), lender: lender.trim() || undefined, principal: p!, charges: filledCharges.map((c) => ({ label: c.label, amount: c.amount! })), rate: r!, interestType: type, months: n, startDate, firstEmiDate: firstEmi, emiOverride: emiValue ?? undefined, note: note.trim() || undefined }
    : null;
  // Below one month's interest a reducing loan never ends; say so instead of showing odd sums.
  const emiTooLow = type === 'reducing' && emiValue !== null && p !== null && r !== null && emiValue <= (p * r) / 1200;
  const preview = input && !emiTooLow ? loanPlan({ ...input, id: 'preview', closed: false, payments: [] }) : null;
  const worked = p !== null && rateOk && monthsOk ? workedOutEmi(p, r, n, type) : 0;

  const setCharge = (i: number, change: Partial<ChargeDraft>) => setCharges((list) => list.map((c, j) => (j === i ? { ...c, ...change } : c)));

  return (
    <form
      className={`money-composer loan-form ${initial ? 'inline' : ''}`}
      aria-label={initial ? `Edit ${initial.name}` : 'Add a loan'}
      onSubmit={(e) => {
        e.preventDefault();
        if (input) void onSubmit(input);
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
    >
      <div className="money-composer-row">
        <label className="money-date grow-field">
          <span className="micro muted">Name</span>
          <input className="filter-input" placeholder="Like Bike loan" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </label>
        <label className="money-date grow-field">
          <span className="micro muted">Lender (optional)</span>
          <input className="filter-input" placeholder="Bank, app or person" value={lender} onChange={(e) => setLender(e.target.value)} />
        </label>
      </div>
      <div className="money-composer-row">
        <label className="money-date">
          <span className="micro muted">Amount borrowed</span>
          <input className="filter-input money-amount-input" inputMode="decimal" placeholder="100000" value={principal} onChange={(e) => setPrincipal(e.target.value)} aria-invalid={principal !== '' && p === null} />
        </label>
        <label className="money-date">
          <span className="micro muted">Interest % a year</span>
          <input className="filter-input loan-small-input" inputMode="decimal" placeholder="12" value={rate} onChange={(e) => setRate(e.target.value)} aria-invalid={r !== null && !rateOk} />
        </label>
        <div className="money-date">
          <span className="micro muted" id={`${id}-type`}>
            Interest type
          </span>
          <div className="segmented" role="radiogroup" aria-labelledby={`${id}-type`}>
            {(['reducing', 'flat'] as const).map((t) => (
              <button key={t} type="button" role="radio" aria-checked={type === t} className={`seg-btn ${type === t ? 'on' : ''}`} onClick={() => setType(t)} title={t === 'reducing' ? 'Interest on what is still owed (a normal EMI)' : 'Interest on the full amount for the whole term'}>
                {t === 'reducing' ? 'Reducing' : 'Flat'}
              </button>
            ))}
          </div>
        </div>
        <label className="money-date">
          <span className="micro muted">Months</span>
          <input className="filter-input loan-small-input" inputMode="numeric" placeholder="12" value={months} onChange={(e) => setMonths(e.target.value.replace(/\D/g, ''))} aria-invalid={months !== '' && !monthsOk} />
        </label>
      </div>
      <div className="money-composer-row">
        <label className="money-date">
          <span className="micro muted">Taken on</span>
          <input
            className="filter-input"
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              if (!firstEmiTouched && e.target.value) setFirstEmi(nextMonth(e.target.value));
            }}
          />
        </label>
        <label className="money-date">
          <span className="micro muted">First EMI on</span>
          <input
            className="filter-input"
            type="date"
            value={firstEmi}
            onChange={(e) => {
              setFirstEmi(e.target.value);
              setFirstEmiTouched(true);
            }}
          />
        </label>
        <label className="money-date">
          <span className="micro muted">Bank’s EMI (optional)</span>
          <input className="filter-input money-amount-input" inputMode="decimal" placeholder={worked ? String(worked) : 'Worked out for you'} value={emi} onChange={(e) => setEmi(e.target.value)} aria-invalid={emi.trim() !== '' && emiValue === null} />
        </label>
      </div>

      <fieldset className="loan-charges">
        <legend className="micro muted">Charges taken out (processing fee, transaction charges…)</legend>
        {charges.map((c, i) => (
          <div key={i} className="money-composer-row">
            <input className="filter-input grow" placeholder="What it was for" aria-label={`Charge ${i + 1} name`} value={c.label} onChange={(e) => setCharge(i, { label: e.target.value })} />
            <input className="filter-input money-amount-input" inputMode="decimal" placeholder="Amount" aria-label={`Charge ${i + 1} amount`} value={c.amount} onChange={(e) => setCharge(i, { amount: e.target.value })} aria-invalid={c.amount !== '' && parseAmount(c.amount) === null} />
            <button type="button" className="icon-btn small" onClick={() => setCharges((list) => list.filter((_, j) => j !== i))} aria-label={`Remove charge ${i + 1}`} title="Remove">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
        <button type="button" className="link-btn" onClick={() => setCharges((list) => [...list, { label: '', amount: '' }])}>
          <Plus size={14} aria-hidden="true" /> Add a charge
        </button>
      </fieldset>

      <input className="filter-input" placeholder="Note (optional)" aria-label="Loan note" value={note} onChange={(e) => setNote(e.target.value)} />

      {emiTooLow && (
        <p className="banner-error" role="alert">
          That EMI doesn’t cover the monthly interest, so the loan would never end.
        </p>
      )}

      {preview && (
        <dl className="loan-facts loan-preview" aria-live="polite">
          <div className="loan-fact">
            <dt>EMI</dt>
            <dd>{fmt(preview.emi)}</dd>
          </div>
          <div className="loan-fact">
            <dt>You receive</dt>
            <dd>{fmt(preview.received)}</dd>
          </div>
          <div className="loan-fact">
            <dt>Total interest</dt>
            <dd>{fmt(preview.totalInterest)}</dd>
          </div>
          <div className="loan-fact">
            <dt>Real yearly rate after charges</dt>
            <dd>{percent(preview.realRate)}</dd>
          </div>
        </dl>
      )}

      <div className="money-composer-row">
        <span className="micro muted">{scheduleWords(startDate, firstEmi, n)}</span>
        <div className="money-composer-buttons">
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn btn-primary" type="submit" disabled={!ready}>
            {!initial && <Plus size={16} aria-hidden="true" />}
            {submitLabel}
          </button>
        </div>
      </div>
    </form>
  );
}
