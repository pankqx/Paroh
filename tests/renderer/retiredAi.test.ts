import { describe, expect, it } from 'vitest';
import { AI_FEATURES, isAiFeatureId, OLLAMA_FEATURES, RETIRED_AI_FEATURES } from '../../src/shared/aiFeatures';

describe('local AI features are gone, voice stays', () => {
  it('lists no feature that uses a local chat model', () => {
    expect(AI_FEATURES.map((f) => f.id)).toEqual(['editors-note', 'transcription', 'read-aloud']);
    expect(OLLAMA_FEATURES).toEqual([]);
  });

  it('refuses to switch a retired feature on', () => {
    for (const id of RETIRED_AI_FEATURES) expect(isAiFeatureId(id)).toBe(false);
    expect(isAiFeatureId('transcription')).toBe(true);
    expect(isAiFeatureId('read-aloud')).toBe(true);
  });
});
