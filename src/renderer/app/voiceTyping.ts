/**
 * "Speak" from the sidebar, the floating menu or Ctrl+K: open today's page and start voice typing there.
 * The page may not exist yet when the button is pressed, so the wish is kept until the editor takes it.
 */
export const VOICE_TYPING = 'paroh:voice-typing';

let wanted = false;

export function requestVoiceTyping(): void {
  wanted = true;
  window.dispatchEvent(new Event(VOICE_TYPING));
}

/** True once, for the editor that answers the request. */
export function takeVoiceTypingRequest(): boolean {
  const w = wanted;
  wanted = false;
  return w;
}
