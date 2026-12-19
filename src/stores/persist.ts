import { createJSONStorage, type StateStorage } from 'zustand/middleware';

import { storage } from '../storage';

const mmkvStateStorage: StateStorage = {
  getItem: (name) => storage.getString(name) ?? null,
  setItem: (name, value) => storage.set(name, value),
  removeItem: (name) => {
    storage.remove(name);
  },
};

/** Synchronous MMKV storage for zustand `persist` (state is hydrated before first render). */
export const mmkvJSONStorage = createJSONStorage(() => mmkvStateStorage);
