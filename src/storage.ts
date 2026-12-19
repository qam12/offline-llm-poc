import { createMMKV } from 'react-native-mmkv';

export const storage = createMMKV({ id: 'offline-llm' });

export function readJSON<T>(key: string, isValid: (v: unknown) => v is T): T | undefined {
  const raw = storage.getString(key);
  if (raw === undefined) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

export function writeJSON(key: string, value: unknown): void {
  storage.set(key, JSON.stringify(value));
}

export function removeKey(key: string): void {
  storage.remove(key);
}

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
