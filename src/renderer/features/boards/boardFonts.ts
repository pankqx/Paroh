// Loaded only when a board is exported: the three faces a board uses, as data URLs, so an exported
// SVG or PNG looks the same on any computer, even one without these fonts.
import sans from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?inline';
import mono from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?inline';
import serif from '@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2?inline';

export const BOARD_FONT_CSS = [
  `@font-face{font-family:'Board Sans';font-weight:100 900;src:url(${sans}) format('woff2')}`,
  `@font-face{font-family:'Board Mono';font-weight:100 900;src:url(${mono}) format('woff2')}`,
  `@font-face{font-family:'Board Serif';font-weight:400;src:url(${serif}) format('woff2')}`,
].join('');
