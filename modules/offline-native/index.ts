import { requireOptionalNativeModule } from 'expo';

export type MemoryInfo = {
  totalBytes: number;
  availBytes: number;
  thresholdBytes: number;
  lowMemory: boolean;
};

type OfflineNativeModule = {
  getMemoryInfo(): Promise<MemoryInfo>;
  sha256File(pathOrUri: string): Promise<string>;
};

// Null when the app was built before this module existed (rebuild needed) or on iOS.
export default requireOptionalNativeModule<OfflineNativeModule>('OfflineNative');
