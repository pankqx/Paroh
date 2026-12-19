import { HandCoins, Landmark, Wallet } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';
import { setChoice, useChoice } from '../../app/devicePrefs';
import { monthlyEmiTotal } from '../../domain/loans';
import { CURRENCIES, CURRENCY_KEY, formatMoney, moneyTotals, type Currency } from '../../domain/money';
import { monthOf, spentIn } from '../../domain/spending';
import { useLoans } from '../../hooks/useLoans';
import { useMoney } from '../../hooks/useMoney';
import { useSpending } from '../../hooks/useSpending';
import { LoansPanel } from './LoansPanel';
import { OwedPanel } from './OwedPanel';
import { SpendingPanel } from './SpendingPanel';

const TABS = ['spending', 'owed', 'loans'] as const;
type MoneyTab = (typeof TABS)[number];
const TAB_KEY = 'paroh.money.tab';
const TAB_LABELS: Record<MoneyTab, string> = { spending: 'Spending', owed: 'Owed', loans: 'Loans' };

/**
 * Money in three parts: what you spent (Spending.md), what you're owed or owe (Money.md) and your loans
 * (Loans.md). A strip on top shows one number from each; the tab you were on is remembered on this device.
 */
export function MoneyPage({ today }: { today: string }) {
  const money = useMoney();
  const spending = useSpending();
  const loans = useLoans();
  const currency = useChoice<Currency>(CURRENCY_KEY, CURRENCIES, '₹');
  const tab = useChoice<MoneyTab>(TAB_KEY, TABS, 'spending');
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const fmt = (n: number) => formatMoney(n, currency);

  const spent = spentIn(spending.entries, monthOf(today));
  const net = moneyTotals(money.entries).net;
  const emis = monthlyEmiTotal(loans.loans, today);

  const pick = (next: MoneyTab) => setChoice(TAB_KEY, next);

  // Arrow keys move between tabs, as screen reader users expect from a tab list.
  const onTabKey = (e: KeyboardEvent) => {
    const at = TABS.indexOf(tab);
    const next = e.key === 'ArrowRight' ? TABS[(at + 1) % TABS.length] : e.key === 'ArrowLeft' ? TABS[(at + TABS.length - 1) % TABS.length] : e.key === 'Home' ? TABS[0] : e.key === 'End' ? TABS[TABS.length - 1] : null;
    if (!next) return;
    e.preventDefault();
    pick(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="page money-page">
      <div className="money-main">
        <header className="money-hero">
          <div>
            <div className="eyebrow">Plan</div>
            <h1 className="page-title">Money</h1>
          </div>
          <div className="segmented money-currency" role="radiogroup" aria-label="Currency">
            {CURRENCIES.map((c) => (
              <button key={c} type="button" role="radio" aria-checked={currency === c} className={`seg-btn ${currency === c ? 'on' : ''}`} onClick={() => setChoice(CURRENCY_KEY, c)}>
                {c}
              </button>
            ))}
          </div>
        </header>

        <div className="money-strip" role="group" aria-label="At a glance">
          <button type="button" className={`money-strip-item ${tab === 'spending' ? 'on' : ''}`} onClick={() => pick('spending')}>
            <span className="money-strip-label">
              <Wallet size={14} aria-hidden="true" /> Spent this month
            </span>
            <span className="money-strip-value">{fmt(spent)}</span>
          </button>
          <button type="button" className={`money-strip-item ${tab === 'owed' ? 'on' : ''}`} onClick={() => pick('owed')}>
            <span className="money-strip-label">
              <HandCoins size={14} aria-hidden="true" /> Net owed to you
            </span>
            <span className={`money-strip-value ${net > 0 ? 'take' : net < 0 ? 'give' : ''}`}>{net > 0 ? `+${fmt(net)}` : fmt(net)}</span>
          </button>
          <button type="button" className={`money-strip-item ${tab === 'loans' ? 'on' : ''}`} onClick={() => pick('loans')}>
            <span className="money-strip-label">
              <Landmark size={14} aria-hidden="true" /> EMIs a month
            </span>
            <span className="money-strip-value">{fmt(emis)}</span>
          </button>
        </div>

        <div className="segmented money-tabs" role="tablist" aria-label="Money" onKeyDown={onTabKey}>
          {TABS.map((t) => (
            <button
              key={t}
              ref={(el) => {
                tabRefs.current[t] = el;
              }}
              type="button"
              role="tab"
              id={`money-tab-${t}`}
              aria-selected={tab === t}
              aria-controls={`money-panel-${t}`}
              tabIndex={tab === t ? 0 : -1}
              className={`seg-btn ${tab === t ? 'on' : ''}`}
              onClick={() => pick(t)}
            >
              {TAB_LABELS[t]}
            </button>
          ))}
        </div>

        <div className="money-panel" role="tabpanel" id={`money-panel-${tab}`} aria-labelledby={`money-tab-${tab}`}>
          {tab === 'spending' && <SpendingPanel today={today} spending={spending} fmt={fmt} />}
          {tab === 'owed' && <OwedPanel today={today} money={money} fmt={fmt} />}
          {tab === 'loans' && <LoansPanel today={today} loans={loans} fmt={fmt} />}
        </div>
      </div>
    </div>
  );
}
