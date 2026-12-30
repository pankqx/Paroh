import { RETIRED_AI_FEATURES, type AiFeatureId } from '../../shared/aiFeatures';
import { readSettings } from '../settings';

/**
 * Read from disk on every call: a switch turned off in Settings stops the very next request (security.md §Consent Model).
 * The retired local-model features (Ollama) are always off, whatever an older settings file says.
 */
export async function aiFeatureEnabled(id: AiFeatureId): Promise<boolean> {
  if (RETIRED_AI_FEATURES.includes(id)) return false;
  return (await readSettings()).aiFeatures?.[id] === true;
}
