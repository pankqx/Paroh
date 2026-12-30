import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { toEntryDate } from '../domain/dates';
import { TimelinePage } from '../features/timeline/TimelinePage';
import { CanvasPage } from '../features/canvas/CanvasPage';
import { EditorPage } from '../features/editor/EditorPage';
import { LookBackSwitch } from '../features/lookback/LookBackSwitch';
import { OnboardingPage } from '../features/onboarding/OnboardingPage';
import { NotepadPage } from '../features/notepad/NotepadPage';
import { useEntries } from '../hooks/useEntries';
import { useVault } from '../hooks/useVault';
import { AppFooter } from './AppFooter';
import { CommandPalette } from './CommandPalette';
import { Dock } from './Dock';
import { GROUPS, tool, toolOf, type ToolId } from './navigation';
import { readSplashStyle, useFrameStyle, useNavStyle } from './devicePrefs';
import { RecorderProvider, useRecorder } from './RecorderContext';
import { SectionTabs } from './SectionTabs';
import { Sidebar } from './Sidebar';
import { RoomSettings } from './RoomSettings';
import { OPEN_ROOM_SETTINGS, type OpenRoomSettingsDetail } from './roomSettingsMenu';
import { Splash, SPLASH_MS } from './Splash';
import { TopBar } from './TopBar';
import { WindowControls, useOwnWindowFrame } from './WindowControls';
import { UpdateReadyCard } from './UpdateReadyCard';
import { LayoutToggles } from './LayoutToggles';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { OPEN_SHORTCUTS, shortcutFor, withKeys } from './keymap';
import { ShortcutSheet } from './ShortcutSheet';
import { QuickSwitcher } from './QuickSwitcher';
import { openNewNote } from '../features/notepad/newNote';
import type { ShortcutId } from '../domain/shortcuts';
import { screenOf, setFocusMode, toggleFocusMode, toggleNav, togglePanel, PANELS, useFocusMode, useNavHidden } from './panels';

// On macOS the system's traffic lights sit inside the window (main/windowFrame.ts); the frame leaves them room.
/*
 * Screens used less often load on first use, so Paroh starts with less code to read. A moment after the window
 * opens they are fetched in the background, so the first visit to each one is quick too.
 */
const SCREENS = {
  AllEntriesPage: () => import('../features/all-entries/AllEntriesPage').then((m) => ({ default: m.AllEntriesPage })),
  AudioLogsPage: () => import('../features/audio-logs/AudioLogsPage').then((m) => ({ default: m.AudioLogsPage })),
  CalendarPage: () => import('../features/calendar/CalendarPage').then((m) => ({ default: m.CalendarPage })),
  ChaptersPage: () => import('../features/chapters/ChaptersPage').then((m) => ({ default: m.ChaptersPage })),
  HabitsPage: () => import('../features/habits/HabitsPage').then((m) => ({ default: m.HabitsPage })),
  HorizonsPage: () => import('../features/horizons/HorizonsPage').then((m) => ({ default: m.HorizonsPage })),
  SettingsPage: () => import('../features/settings/SettingsPage').then((m) => ({ default: m.SettingsPage })),
  HealingPromptsPage: () => import('../features/healing/HealingPromptsPage').then((m) => ({ default: m.HealingPromptsPage })),
  TodoPage: () => import('../features/todo/TodoPage').then((m) => ({ default: m.TodoPage })),
  MoneyPage: () => import('../features/money/MoneyPage').then((m) => ({ default: m.MoneyPage })),
  BoardsPage: () => import('../features/boards/BoardsPage').then((m) => ({ default: m.BoardsPage })),
  PlannerPage: () => import('../features/planner/PlannerPage').then((m) => ({ default: m.PlannerPage })),
  LibraryPage: () => import('../features/library/LibraryPage').then((m) => ({ default: m.LibraryPage })),
};
const AllEntriesPage = lazy(SCREENS.AllEntriesPage);
const AudioLogsPage = lazy(SCREENS.AudioLogsPage);
const CalendarPage = lazy(SCREENS.CalendarPage);
const ChaptersPage = lazy(SCREENS.ChaptersPage);
const HabitsPage = lazy(SCREENS.HabitsPage);
const HorizonsPage = lazy(SCREENS.HorizonsPage);
const SettingsPage = lazy(SCREENS.SettingsPage);
const HealingPromptsPage = lazy(SCREENS.HealingPromptsPage);
const TodoPage = lazy(SCREENS.TodoPage);
const MoneyPage = lazy(SCREENS.MoneyPage);
const BoardsPage = lazy(SCREENS.BoardsPage);
const PlannerPage = lazy(SCREENS.PlannerPage);
const LibraryPage = lazy(SCREENS.LibraryPage);
const prefetchScreens = () => Object.values(SCREENS).forEach((load) => void load().catch(() => undefined));

const MAC_INSET = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform) && window.paroh?.platform === 'desktop';

export type View =
  | { name: 'canvas' }
  | { name: 'timeline' }
  | { name: 'calendar' }
  | { name: 'entries'; query: string; from?: string; to?: string }
  | { name: 'editor'; date: string }
  | { name: 'habits' }
  | { name: 'todo' }
  /** Money to take and to give. */
  | { name: 'money' }
  | { name: 'audio' }
  | { name: 'prompts' }
  | { name: 'chapters' }
  | { name: 'horizons' }
  | { name: 'boards'; id?: string }
  /** Pages, optionally opened on one page. */
  | { name: 'pages'; id?: string }
  /** The Notepad, optionally opened on one note. */
  | { name: 'notepad'; id?: string }
  | { name: 'planner' }
  /** Everything in one place, searchable by words or by meaning. */
  | { name: 'library' }
  | { name: 'settings' };
export type Navigate = (view: View) => void;

export function App() {
  const [view, setView] = useState<View>({ name: 'canvas' });
  const { entries, error, refresh } = useEntries();
  const vault = useVault(useCallback(() => void refresh(), [refresh]));
  const today = toEntryDate(new Date());
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  // On narrow screens the rail is a drawer behind the menu button.
  const [navOpen, setNavOpen] = useState(false);
  // The sidebar, or the floating menu along the bottom (Settings → Layout).
  const navStyle = useNavStyle();
  const frames = useFrameStyle();
  // Every panel can be hidden (Ctrl+\ and friends); focus mode hides all of them at once.
  const navHidden = useNavHidden();
  const focusMode = useFocusMode();
  const ownFrame = useOwnWindowFrame();
  const [paletteOpen, setPaletteOpen] = useState(false);
  // The gear's panel: this room's settings. Opened from the top bar, or by a room ("Set up dictation").
  const [roomSettings, setRoomSettings] = useState<OpenRoomSettingsDetail | null>(null);
  const gearRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const open = (e: Event) => setRoomSettings((e as CustomEvent<OpenRoomSettingsDetail>).detail ?? {});
    window.addEventListener(OPEN_ROOM_SETTINGS, open);
    return () => window.removeEventListener(OPEN_ROOM_SETTINGS, open);
  }, []);
  const closeRoomSettings = useCallback(() => setRoomSettings(null), []);

  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);

  // The opening plays over the app while it gets ready underneath (Settings → Layout: Full, Short or Off),
  // so the room is already there when it lifts. Any key or click ends it sooner.
  const [splashStyle] = useState(readSplashStyle);
  const [splashDone, setSplashDone] = useState(splashStyle === 'off');
  const skipSplash = useCallback(() => setSplashDone(true), []);
  useEffect(() => {
    void window.paroh.settings.get().then((s) => setOnboarded(s.onboarded));
    const t = window.setTimeout(() => setSplashDone(true), SPLASH_MS[splashStyle]);
    const later = window.setTimeout(prefetchScreens, 2500);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(later);
    };
  }, [splashStyle]);

  // Back and forward, like a browser or a file manager: Alt+Left and Alt+Right, or the mouse's side buttons.
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  }, [view]);
  const back = useRef<View[]>([]);
  const forward = useRef<View[]>([]);
  const navigate = useCallback<Navigate>(
    (next) => {
      const cur = viewRef.current;
      if (JSON.stringify(cur) !== JSON.stringify(next)) {
        back.current = [...back.current.slice(-49), cur];
        forward.current = [];
      }
      setView(next);
      setNavOpen(false);
      setRoomSettings(null);
      if (next.name !== 'editor') void refresh();
    },
    [refresh],
  );
  const go = useCallback(
    (dir: 'back' | 'forward') => {
      const from = dir === 'back' ? back : forward;
      const to = dir === 'back' ? forward : back;
      const next = from.current.at(-1);
      if (!next) return;
      from.current = from.current.slice(0, -1);
      to.current = [...to.current, viewRef.current];
      setView(next);
      setNavOpen(false);
      setRoomSettings(null);
    },
    [],
  );
  // Every app-wide shortcut, read from the keymap (Settings → Keyboard shortcuts can change each one).
  const [sheetOpen, setSheetOpen] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const closeSwitcher = useCallback(() => setSwitcherOpen(false), []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const id = shortcutFor(e);
      if (!id) return;
      const target = GO_TO[id];
      switch (id) {
        case 'palette':
          setPaletteOpen(true);
          break;
        case 'shortcuts':
          setSheetOpen((o) => !o);
          break;
        case 'settings':
          navigate({ name: 'settings' });
          break;
        case 'quickSwitcher':
          setPaletteOpen(false);
          setSwitcherOpen(true);
          break;
        case 'newNote':
          void openNewNote(navigate);
          break;
        case 'quickNote':
          void window.paroh.quickNote.open();
          break;
        case 'back':
        case 'forward':
          go(id);
          break;
        case 'focus':
          toggleFocusMode();
          break;
        case 'nav':
          toggleNav();
          break;
        case 'panelLeft':
        case 'panelRight':
        case 'panelBottom': {
          const side = id === 'panelLeft' ? 'left' : id === 'panelRight' ? 'right' : 'bottom';
          const screen = screenOf(viewRef.current);
          if (screen && PANELS[screen][side]) togglePanel(screen, side);
          // A screen with no left panel: the left panel shortcut hides the menu instead.
          else if (side === 'left') toggleNav();
          else return;
          break;
        }
        default:
          // The rest (save, record, new task, the Notes tabs) belong to the screen that has them.
          if (!target) return;
          navigate(tool(target).open(toEntryDate(new Date())));
      }
      e.preventDefault();
    };
    // Mouse buttons 3 and 4 are the back and forward side buttons.
    const onMouse = (e: MouseEvent) => {
      if (e.button === 3 || e.button === 4) {
        e.preventDefault();
        go(e.button === 3 ? 'back' : 'forward');
      }
    };
    const openSheet = () => setSheetOpen(true);
    window.addEventListener('keydown', onKey);
    window.addEventListener('mouseup', onMouse);
    window.addEventListener(OPEN_SHORTCUTS, openSheet);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mouseup', onMouse);
      window.removeEventListener(OPEN_SHORTCUTS, openSheet);
    };
  }, [navigate, go]);
  const room = toolOf(view, today);
  const openEntry = useCallback((date: string) => setView({ name: 'editor', date }), []);
  const refreshList = useCallback(() => void refresh(), [refresh]);

  const ready = onboarded !== null;
  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>{!splashDone && splashStyle !== 'off' && <Splash key="splash" style={splashStyle} onSkip={skipSplash} />}</AnimatePresence>
      {ready && !onboarded && (
        <OnboardingPage
          onDone={() => {
            setOnboarded(true);
            void refresh();
          }}
        />
      )}
      {ready && onboarded && (
        <RecorderProvider>
            <div className={`app nav-${navStyle} ${navOpen ? 'nav-open' : ''} ${navHidden ? 'nav-hidden' : ''} ${focusMode ? 'focus-mode' : ''} ${ownFrame ? 'own-frame' : ''} ${MAC_INSET ? 'mac-inset' : ''} ${frames === 'framed' ? 'framed' : ''}`}>
              {navOpen && <div className="nav-backdrop" aria-hidden="true" onClick={() => setNavOpen(false)} />}
              <Sidebar view={view} today={today} vaultPath={vault.path} onNavigate={navigate} onChooseVault={vault.choose} onOpenPalette={() => setPaletteOpen(true)} />
              <div className="app-body">
                <TopBar
                  crumb={crumbFor(view, today)}
                  navOpen={navOpen}
                  onMenu={() => setNavOpen((o) => !o)}
                  onOpenPalette={() => setPaletteOpen(true)}
                  onOpenSettings={() => navigate({ name: 'settings' })}
                  showSearch={navStyle === 'dock'}
                  onRoomSettings={room === 'settings' ? undefined : () => setRoomSettings((o) => (o ? null : {}))}
                  roomSettingsOpen={roomSettings !== null}
                  roomLabel={tool(room).label}
                  gearRef={gearRef}
                  layout={<LayoutToggles screen={screenOf(view)} navStyle={navStyle} navHidden={navHidden} />}
                />
                {roomSettings && room !== 'settings' && (
                  <RoomSettings room={room} label={tool(room).label} focus={roomSettings.focus} anchor={gearRef} onClose={closeRoomSettings} onOpenAll={() => navigate({ name: 'settings' })} />
                )}
                <main className="app-main">
                  {view.name !== 'editor' && <SectionTabs view={view} today={today} onNavigate={navigate} />}
                  {/* Each screen rises into place, so a change of room is felt, not just seen. */}
                  <motion.div
                    key={view.name === 'editor' ? `editor:${view.date}` : view.name}
                    className={view.name === 'notepad' || view.name === 'pages' || view.name === 'planner' ? 'view view-fill' : 'view'}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                  >
                    {/* A screen that throws shows a calm card here; the menu and top bar keep working. */}
                    <ErrorBoundary onLeave={view.name === 'canvas' ? undefined : { label: 'Go home', run: () => navigate({ name: 'canvas' }) }}>
                      <Suspense fallback={null}>
                      {view.name === 'canvas' && (
                        // The footer (the big Paroh mark, links and the vault path) lives on the Settings page only.
                        <HomeCanvas today={today} entries={entries} loadError={error} onOpenEntry={openEntry} onEntriesChanged={refreshList} onNavigate={navigate} />
                      )}
                      {view.name === 'prompts' && <HealingPromptsPage today={today} entryDates={entries.map((e) => e.date)} onOpenEntry={openEntry} onChanged={refreshList} />}
                      {view.name === 'chapters' && <ChaptersPage today={today} onOpenEntry={openEntry} onOpenRange={(from, to) => navigate({ name: 'entries', query: '', from, to })} switcher={<LookBackSwitch value="chapters" onChange={(name) => navigate({ name })} />} />}
                      {view.name === 'horizons' && <HorizonsPage today={today} entries={entries} onOpenEntry={openEntry} switcher={<LookBackSwitch value="horizons" onChange={(name) => navigate({ name })} />} />}
                      {view.name === 'settings' && (
                        <>
                          <SettingsPage onVaultChanged={refreshList} />
                          <AppFooter today={today} vaultPath={vault.path} onNavigate={navigate} />
                        </>
                      )}
                      {view.name === 'habits' && <HabitsPage today={today} />}
                      {view.name === 'todo' && <TodoPage today={today} />}
                      {view.name === 'money' && <MoneyPage today={today} />}
                      {view.name === 'boards' && <BoardsPage today={today} openId={view.id} />}
                      {view.name === 'library' && <LibraryPage onNavigate={navigate} />}
                      {(view.name === 'notepad' || view.name === 'pages') && (
                        <NotepadPage
                          openId={view.name === 'notepad' ? view.id : undefined}
                          page={view.name === 'pages' ? { id: view.id } : undefined}
                          onOpen={(id) => setView({ name: 'notepad', id })}
                          onOpenPage={(id) => setView({ name: 'pages', id })}
                          onNavigate={navigate}
                        />
                      )}
                      {view.name === 'planner' && <PlannerPage today={today} entries={entries} onOpenEntry={openEntry} />}
                      {view.name === 'audio' && <AudioLogsPage today={today} onOpenEntry={openEntry} />}
                      {view.name === 'timeline' && <TimelinePage today={today} entries={entries} onOpenEntry={openEntry} />}
                      {view.name === 'calendar' && <CalendarPage today={today} entries={entries} onOpenEntry={openEntry} />}
                      {view.name === 'entries' && <AllEntriesPage key={`${view.from ?? ''}:${view.to ?? ''}`} query={view.query} initialFrom={view.from} initialTo={view.to} onQuery={(query) => setView({ ...view, query })} onOpenEntry={openEntry} />}
                      {view.name === 'editor' && (
                        <EditorPage
                          key={view.date}
                          date={view.date}
                          entries={entries}
                          onOpenEntry={openEntry}
                          onOpenPage={(id) => navigate({ name: 'pages', id })}
                          onOpenNote={(id) => navigate({ name: 'notepad', id })}
                          onBack={() => navigate({ name: 'canvas' })}
                          onSaved={refreshList}
                          tabs={<SectionTabs view={view} today={today} onNavigate={navigate} />}
                        />
                      )}
                      </Suspense>
                    </ErrorBoundary>
                  </motion.div>
                </main>
              </div>
              {/* The floating menu, on every screen. Notes and Boards leave room for it under their own bars. */}
              {navStyle === 'dock' && !navHidden && !focusMode && <Dock today={today} view={view} onNavigate={navigate} onOpenPalette={() => setPaletteOpen(true)} />}
              {focusMode && ownFrame && (
                <>
                  <div className="focus-drag" aria-hidden="true" />
                  <WindowControls className="focus-win" side="left" />
                  <WindowControls className="focus-win focus-win-right" side="right" />
                </>
              )}
              {focusMode && (
                <button className="focus-exit" onClick={() => setFocusMode(false)} title={withKeys('Leave focus mode', 'focus')}>
                  Leave focus
                </button>
              )}
              {/* A downloaded update: restart now or later. Kept out of focus mode so writing is never interrupted. */}
              {!focusMode && <UpdateReadyCard />}
              {switcherOpen && <QuickSwitcher entries={entries} onClose={closeSwitcher} onNavigate={navigate} />}
              {sheetOpen && <ShortcutSheet onClose={() => setSheetOpen(false)} onEdit={() => (setSheetOpen(false), navigate({ name: 'settings' }), window.setTimeout(() => document.getElementById('set-keys')?.scrollIntoView({ block: 'start' }), 120))} />}
              {paletteOpen && <PaletteWithRecorder today={today} onClose={() => setPaletteOpen(false)} onNavigate={navigate} onSearch={(query) => navigate({ name: 'entries', query })} />}
            </div>
        </RecorderProvider>
      )}
    </MotionConfig>
  );
}

/** The "Go to" shortcuts and the tool each one opens. */
const GO_TO: Partial<Record<ShortcutId, ToolId>> = {
  goHome: 'home',
  goToday: 'today',
  goJournal: 'journal',
  goNotes: 'notepad',
  goCalendar: 'planner',
  goTasks: 'tasks',
  goHabits: 'habits',
  goMoney: 'money',
  goAudio: 'audio',
  goLookback: 'lookback',
};

/** "Write  /  Journal", "Plan  /  Tasks", or just "Home". */
function crumbFor(view: View, today: string): string {
  const t = tool(toolOf(view, today));
  const group = GROUPS.find((g) => g.id === t.group);
  return group ? `${group.label}  /  ${t.label}` : t.label;
}

/** Home, with the voice button wired to the recorder (which only exists inside RecorderProvider). */
function HomeCanvas(props: Omit<Parameters<typeof CanvasPage>[0], 'onVoice'>) {
  const recorder = useRecorder();
  return <CanvasPage {...props} onVoice={recorder.toggle} />;
}

function PaletteWithRecorder(props: Omit<Parameters<typeof CommandPalette>[0], 'onVoice'>) {
  const recorder = useRecorder();
  return <CommandPalette {...props} onVoice={recorder.toggle} />;
}
