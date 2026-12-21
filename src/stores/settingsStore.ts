import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import {
  DEFAULT_CONTEXT_TOKENS,
  DEFAULT_MAX_TOKENS,
  DEFAULT_SYSTEM_PROMPT,
  DEFAULT_TEMPERATURE,
  DEFAULT_THREADS,
  DEFAULT_TOP_P,
} from '../config/defaults';
import type { ModelEntry } from '../types/manifest';
import { mmkvJSONStorage } from './persist';

export type Settings = {
  displayName: string;
  systemPrompt: string;
  /** Use the active model's manifest `defaultParams` for temperature/topP/maxTokens. */
  useModelDefaults: boolean;
  temperature: number;
  topP: number;
  maxTokens: number;
  contextTokens: number;
  threads: number;
  showMetrics: boolean;
  /** Debug: make the next model load throw, to test fallback (PLAN Phase 4). */
  simulateLoadFailure: boolean;
  disclaimerDismissed: boolean;
};

export const DEFAULT_SETTINGS: Settings = {
  displayName: '',
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  useModelDefaults: true,
  temperature: DEFAULT_TEMPERATURE,
  topP: DEFAULT_TOP_P,
  maxTokens: DEFAULT_MAX_TOKENS,
  contextTokens: DEFAULT_CONTEXT_TOKENS,
  threads: DEFAULT_THREADS,
  showMetrics: true,
  simulateLoadFailure: false,
  disclaimerDismissed: false,
};

type SettingsState = Settings & {
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
};

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) => set(patch),
      reset: () =>
        set((s) => ({
          ...DEFAULT_SETTINGS,
          displayName: s.displayName,
          disclaimerDismissed: s.disclaimerDismissed,
        })),
    }),
    { name: 'settings', storage: mmkvJSONStorage, version: 1 },
  ),
);

export type SamplingParams = { temperature: number; topP: number; maxTokens: number };

/**
 * Sampling values for a reply: the model's recommended `defaultParams` from the manifest,
 * unless the user turned that off (or no model is known), then the Settings values.
 */
export function genParamsFor(model?: ModelEntry): SamplingParams {
  const s = useSettings.getState();
  if (s.useModelDefaults && model) return { ...model.defaultParams };
  return { temperature: s.temperature, topP: s.topP, maxTokens: s.maxTokens };
}
