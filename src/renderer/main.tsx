import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/inter/opsz.css';
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
import '@fontsource-variable/sora/wght.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/silkscreen/400.css';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/fraunces/full-italic.css';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/opsz-italic.css';
import '@fontsource-variable/caveat/wght.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/home.css';
import './styles/editor.css';
import './styles/todo.css';
import './styles/habits.css';
import './styles/boards.css';
import './styles/planner.css';
import './styles/app.css';
import './styles/notepad.css';
import 'katex/dist/katex.min.css';
import './styles/pages.css';
import './styles/ask.css';
import './styles/library.css';
import './styles/timeline.css';
import { App } from './app/App';
import { applyAppearance } from './app/theme';
import { QuickNote } from './features/notepad/QuickNote';

applyAppearance();

// The floating quick note (Ctrl+Alt+N) is the same app in a small window, opened at #quick-note.
const quick = window.location.hash === '#quick-note';
if (quick) document.documentElement.classList.add('is-quick-note');

createRoot(document.getElementById('root')!).render(<StrictMode>{quick ? <QuickNote /> : <App />}</StrictMode>);
