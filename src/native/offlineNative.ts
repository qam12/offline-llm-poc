import OfflineNative, { type MemoryInfo } from '../../modules/offline-native';

export type { MemoryInfo };

/** True once the app has been rebuilt with modules/offline-native. */
export const hasNativeHelpers = OfflineNative !== null;

export async function getMemoryInfo(): Promise<MemoryInfo | null> {
  if (!OfflineNative) return null;
  return OfflineNative.getMemoryInfo();
}

export async function sha256File(pathOrUri: string): Promise<string> {
  if (!OfflineNative) {
    throw new Error('Native helpers missing: rebuild the app (modules/offline-native).');
  }
  return OfflineNative.sha256File(pathOrUri);
}
