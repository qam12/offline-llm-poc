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
import { mmkvJSONStorage } from './persist';

export type Settings = {
  displayName: string;
  systemPrompt: string;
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
