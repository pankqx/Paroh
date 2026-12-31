import { useEffect, useState } from 'react';
import { appShell } from '../../app/shell';
import { AI_FEATURES } from '../../../shared/aiFeatures';
import { SupportLine } from '../../components/SupportLine';
import { AppearancePicker } from '../../components/AppearancePicker';
import { chooseVaultFolder } from '../../hooks/useVault';
import { UpdatesPanel } from './UpdatesPanel';
import { TopBarSetting, isLinux } from './TopBarSetting';
import { AiFeatureRow, ReminderField, useSettingsView } from './SettingRows';
import { AboutSection } from './AboutSection';
import { ShortcutsSetting } from './ShortcutsSetting';
import { HOME_WORDS_KEY, LABS_KEY, SIDEBAR_SLIM_KEY, setFlag, setNavStyle, setFrameStyle, setSplashStyle, setWindowButtonsSide, useFrameStyle, useHomeWords, useSplashStyle, useLabs, useNavStyle, useSidebarSlim, useWindowButtonsSide, type FrameStyle, type NavStyle, type SplashStyle, type WindowButtonsSide } from '../../app/devicePrefs';

interface Props {
  onVaultChanged: () => void;
}

type Status = { kind: 'idle' } | { kind: 'busy'; label: string } | { kind: 'done'; message: string } | { kind: 'error'; message: string };

/** Vault, AI features, reminder, export/import, privacy and about (feature-specifications.md §12). */
export function SettingsPage({ onVaultChanged }: Props) {
  const [settings, load] = useSettingsView();
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const mobile = window.paroh.platform === 'mobile';
  const shell = appShell();
  const labs = useLabs();

  useEffect(() => {
    // Progress can arrive after the export's result, so it only ever updates a running export.
    return window.paroh.vault.onExportProgress(({ done, total }) => setStatus((s) => (s.kind === 'busy' ? { kind: 'busy', label: `Exporting… ${done} of ${total} files` } : s)));
  }, []);

  async function changeVault() {
    if (await chooseVaultFolder()) {
      await load();
      onVaultChanged();
    }
  }

  async function exportVault() {
    setStatus({ kind: 'busy', label: 'Exporting…' });
    const r = await window.paroh.vault.export();
    if (!r.ok) return setStatus({ kind: 'error', message: r.error });
    if (!r.value) return setStatus({ kind: 'idle' });
    setStatus({ kind: 'done', message: `Exported ${r.value.files} ${r.value.files === 1 ? 'file' : 'files'} to ${r.value.path}.` });
  }

  async function importVault() {
    setStatus({ kind: 'busy', label: 'Importing…' });
    const r = await window.paroh.vault.import();
    if (!r.ok) return setStatus({ kind: 'error', message: r.error });
    if (!r.value) return setStatus({ kind: 'idle' });
    setStatus({ kind: 'done', message: `Imported ${r.value.files} files. Paroh is now using ${r.value.path}.` });
    await load();
    onVaultChanged();
  }

  return (
    <div className="page settings">
      <div className="page-head">
        <h1 className="page-title">Settings</h1>
      </div>

      {status.kind !== 'idle' && (
        <div className={status.kind === 'error' ? 'banner-error' : 'banner-info'} role={status.kind === 'error' ? 'alert' : 'status'}>
          {status.kind === 'busy' ? status.label : status.message}
        </div>
      )}

      <section className="card settings-section" aria-labelledby="set-look">
        <h2 className="card-title" id="set-look">
          Appearance
        </h2>
        <p className="small muted">Every colour theme and type style. Paper is the calm daylight one Paroh opens in; Night and Forest are easy on the eyes for long evenings. Saved on this device only.</p>
        <AppearancePicker />
      </section>

      <LayoutSetting />

      {!mobile && <ShortcutsSetting />}

      <HomeSetting />

      <DemoSetting />

      <section className="card settings-section" aria-labelledby="set-labs">
        <h2 className="card-title" id="set-labs">
          Labs
        </h2>
        <ul className="ai-list">
          <li className="ai-row">
            <label className="switch-label">
              <input type="checkbox" role="switch" checked={labs} onChange={(e) => setFlag(LABS_KEY, e.target.checked)} aria-describedby="labs-desc" />
              <span className="ai-name">Boards and Library</span>
            </label>
            <p className="small muted" id="labs-desc">
              These work, but they are still being finished. Switch them on to see them in the side bar, on Home and in Ctrl+K. Anything you made in them stays in your vault either way.
            </p>
          </li>
        </ul>
      </section>

      <section className="card settings-section" aria-labelledby="set-vault">
        <h2 className="card-title" id="set-vault">
          Vault
        </h2>
        {shell === 'web' ? (
          <p className="small muted">Your journal is kept in this browser, on this device only, and nothing is sent anywhere. Clearing this site’s data in the browser deletes it, so for a journal you want to keep for years, use the desktop or phone app.</p>
        ) : shell === 'ios' ? (
          <p className="small muted">Your journal is a folder of plain Markdown files. In the Files app it is under On My iPhone › Paroh › Paroh. To keep it in step with your computer, copy or sync that folder.</p>
        ) : mobile ? (
          <p className="small muted">Your journal is a folder of plain Markdown files in this phone’s Documents/Paroh folder. To keep it in step with your computer, point a sync app such as Syncthing at that folder.</p>
        ) : (
          <p className="small muted">Your journal is a folder of plain Markdown files. You can open it in any editor, back it up, or sync it with tools you already trust.</p>
        )}
        <code className="vault-path-full">{shell === 'web' ? 'This browser (IndexedDB)' : (settings?.vaultPath ?? '…')}</code>
        {!mobile && (
          <div className="settings-actions">
            <button className="btn" onClick={() => void window.paroh.vault.reveal()}>
              Show folder
            </button>
            <button className="btn" onClick={() => void changeVault()}>
              Change folder
            </button>
          </div>
        )}
      </section>

      {shell === 'web' && (
        <section className="card settings-section" aria-labelledby="set-export">
          <h2 className="card-title" id="set-export">
            Keep a copy
          </h2>
          <p className="small muted">Download one .zip of every entry, note, recording and list kept in this browser. Do it now and then, so clearing the browser never costs you your journal. The desktop app’s Import opens it.</p>
          <div className="settings-actions">
            <button className="btn btn-primary" onClick={() => void exportVault()} disabled={status.kind === 'busy'}>
              Download a copy (.zip)
            </button>
          </div>
        </section>
      )}

      {mobile && (
        <section className="card settings-section" aria-labelledby="set-desktop">
          <h2 className="card-title" id="set-desktop">
            In the desktop app
          </h2>
          <p className="small muted">
            {shell === 'web'
              ? 'Import, the daily reminder, voice typing and the AI features live in the desktop app for now.'
              : 'Export and import, the daily reminder, voice typing and the AI features live in the desktop app for now. Everything you write here shows up there once the folder syncs.'}
          </p>
        </section>
      )}

      {!mobile && (
        <>
          <section className="card settings-section" aria-labelledby="set-export">
            <h2 className="card-title" id="set-export">
              Export and import
            </h2>
            <p className="small muted">Export makes one .zip of every entry, recording, story and setting in your vault. Import unpacks an export into an empty folder and switches to it.</p>
            <div className="settings-actions">
              <button className="btn btn-primary" onClick={() => void exportVault()} disabled={status.kind === 'busy'}>
                Export vault as .zip
              </button>
              <button className="btn" onClick={() => void importVault()} disabled={status.kind === 'busy'}>
                Import an export…
              </button>
            </div>
          </section>

          {isLinux() && <TopBarSetting settings={settings} onChanged={() => void load()} />}

          <section className="card settings-section" aria-labelledby="set-reminder">
            <h2 className="card-title" id="set-reminder">
              Daily reminder
            </h2>
            <p className="small muted">One quiet notification a day. It never mentions missed days.</p>
            <ReminderField settings={settings} onChanged={() => void load()} />
          </section>

          <section className="card settings-section" aria-labelledby="set-ai">
            <h2 className="card-title" id="set-ai">
              AI features
            </h2>
            <p className="small muted">Every AI feature is off until you switch it on, one at a time. Paroh works fully without any of them, and none of them uses a chat model on your laptop.</p>
            <ul className="ai-list">
              {AI_FEATURES.map((f) => (
                <AiFeatureRow key={f.id} id={f.id} settings={settings} onChanged={() => void load()} />
              ))}
            </ul>
          </section>
        </>
      )}

      <section className="settings-section" aria-labelledby="set-privacy">
        <h2 className="section-title" id="set-privacy">
          Privacy and support
        </h2>
        <SupportLine />
      </section>

      <section className="card settings-section" aria-labelledby="set-updates">
        <h2 className="card-title" id="set-updates">
          Updates
        </h2>
        <UpdatesPanel />
      </section>

      <AboutSection version={settings?.version} />
    </div>
  );
}

/** The demo: a page, a note, tasks, a habit and a board that show what Paroh can do. */
function DemoSetting() {
  const [on, setOn] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void window.paroh.demo.status().then((r) => {
      if (live && r.ok) setOn(r.value.on);
    });
    return () => {
      live = false;
    };
  }, []);

  async function change(next: boolean) {
    setBusy(true);
    setMessage(null);
    const r = await window.paroh.demo.setOn(next);
    setBusy(false);
    if (!r.ok) return setMessage(`That did not work: ${r.error}`);
    setOn(r.value.on);
    if (r.value.on) setMessage('Added. Open Pages and start with "Welcome to Paroh".');
    else if (r.value.kept) setMessage(`Removed. ${r.value.kept === 1 ? 'One demo note you edited was' : `${r.value.kept} demo notes you edited were`} kept. The demo pages are in the trash in Pages.`);
    else setMessage('Removed. The demo pages are in the trash in Pages, if you want one back.');
  }

  return (
    <section className="card settings-section" aria-labelledby="set-demo">
      <h2 className="card-title" id="set-demo">
        Demo
      </h2>
      <ul className="ai-list">
        <li className="ai-row">
          <label className="switch-label">
            <input type="checkbox" role="switch" checked={on ?? false} disabled={on === null || busy} onChange={(e) => void change(e.target.checked)} aria-describedby="demo-desc" />
            <span className="ai-name">Show the demo</span>
          </label>
          <p className="small muted" id="demo-desc">
            A welcome page with a weekly-review template, a note in a folder, three tasks, a habit, a board and two money entries, so you can see everything Paroh does. Switching it off takes away only what the demo added.
          </p>
          {message && (
            <p className="small" role="status">
              {message}
            </p>
          )}
        </li>
      </ul>
    </section>
  );
}

/** What Home shows. Saved on this device only. */
function HomeSetting() {
  const words = useHomeWords();
  return (
    <section className="card settings-section" aria-labelledby="set-home">
      <h2 className="card-title" id="set-home">
        Home
      </h2>
      <ul className="ai-list">
        <li className="ai-row">
          <label className="switch-label">
            <input type="checkbox" role="switch" checked={words} onChange={(e) => setFlag(HOME_WORDS_KEY, e.target.checked)} aria-describedby="home-words-desc" />
            <span className="ai-name">Daily English</span>
          </label>
          <p className="small muted" id="home-words-desc">
            One everyday English word and one Gen Z word each day, with what they mean and two examples. Built in, so it works offline.
          </p>
        </li>
      </ul>
    </section>
  );
}

const NAV_CHOICES: { id: NavStyle; label: string; desc: string }[] = [
  { id: 'sidebar', label: 'Sidebar', desc: 'Every tool listed by name down the left, with Search and Speak at the top.' },
  { id: 'dock', label: 'Floating menu', desc: 'The whole window for your words, with every tool in a small bar along the bottom that steps aside while you type.' },
];

/** How you move around: the sidebar or the floating menu. Saved on this device only. */
const WINDOW_CHOICES: { id: WindowButtonsSide; label: string; desc: string }[] = [
  { id: 'right', label: 'On the right', desc: 'Minimise, maximise and close at the top right, like Ubuntu and Windows.' },
  { id: 'left', label: 'On the left', desc: 'Close, minimise and maximise as three coloured lights at the top left, like a Mac.' },
];

const SPLASH_CHOICES: { id: SplashStyle; label: string; desc: string }[] = [
  { id: 'full', label: 'Full', desc: 'About two and a half seconds: the dots fly in and form the P, a ring of light, then the name. Any key or click skips it.' },
  { id: 'short', label: 'Short', desc: 'Under a second: the mark and the name, then straight in.' },
  { id: 'off', label: 'Off', desc: 'No opening at all: Paroh opens straight on Home.' },
];

const FRAME_CHOICES: { id: FrameStyle; label: string; desc: string }[] = [
  { id: 'open', label: 'Open', desc: 'The sidebar, lists and page meet on thin lines.' },
  { id: 'framed', label: 'Framed', desc: 'Each panel sits in its own closed box with rounded corners, like a code editor.' },
];

function LayoutSetting() {
  const nav = useNavStyle();
  const slim = useSidebarSlim();
  const winSide = useWindowButtonsSide();
  const splash = useSplashStyle();
  const frames = useFrameStyle();
  const desktop = window.paroh.platform === 'desktop';
  return (
    <section className="card settings-section" aria-labelledby="set-layout">
      <h2 className="card-title" id="set-layout">
        Layout
      </h2>
      <div className="segmented" role="radiogroup" aria-label="Navigation">
        {NAV_CHOICES.map((c) => (
          <button key={c.id} role="radio" aria-checked={nav === c.id} className={`seg-btn ${nav === c.id ? 'on' : ''}`} onClick={() => setNavStyle(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="small muted">{NAV_CHOICES.find((c) => c.id === nav)?.desc}</p>
      {nav === 'sidebar' && (
        <label className="switch-label">
          <input type="checkbox" role="switch" checked={slim} onChange={(e) => setFlag(SIDEBAR_SLIM_KEY, e.target.checked)} />
          <span className="ai-name">Fold the sidebar to icons</span>
        </label>
      )}
      <h3 className="ai-name" id="set-frames">
        Page frames
      </h3>
      <div className="segmented" role="radiogroup" aria-labelledby="set-frames">
        {FRAME_CHOICES.map((c) => (
          <button key={c.id} role="radio" aria-checked={frames === c.id} className={`seg-btn ${frames === c.id ? 'on' : ''}`} onClick={() => setFrameStyle(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="small muted">{FRAME_CHOICES.find((c) => c.id === frames)?.desc}</p>
      {desktop && (
        <>
          <h3 className="ai-name" id="set-winbtns">
            Window buttons
          </h3>
          <div className="segmented" role="radiogroup" aria-labelledby="set-winbtns">
            {WINDOW_CHOICES.map((c) => (
              <button key={c.id} role="radio" aria-checked={winSide === c.id} className={`seg-btn ${winSide === c.id ? 'on' : ''}`} onClick={() => setWindowButtonsSide(c.id)}>
                {c.label}
              </button>
            ))}
          </div>
          <p className="small muted">{WINDOW_CHOICES.find((c) => c.id === winSide)?.desc}</p>
        </>
      )}
      <h3 className="ai-name" id="set-splash">
        Opening animation
      </h3>
      <div className="segmented" role="radiogroup" aria-labelledby="set-splash">
        {SPLASH_CHOICES.map((c) => (
          <button key={c.id} role="radio" aria-checked={splash === c.id} className={`seg-btn ${splash === c.id ? 'on' : ''}`} onClick={() => setSplashStyle(c.id)}>
            {c.label}
          </button>
        ))}
      </div>
      <p className="small muted">{SPLASH_CHOICES.find((c) => c.id === splash)?.desc} It shows the next time Paroh opens.</p>
    </section>
  );
}
