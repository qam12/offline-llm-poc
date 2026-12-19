import * as FileSystem from 'expo-file-system/legacy';
import DeviceInfo from 'react-native-device-info';

import { getMemoryInfo } from '../native/offlineNative';

export type DeviceSnapshot = {
  /** Marketed RAM size in GB (e.g. 4 for a phone that reports 3.6 GiB usable). */
  totalRamGB: number;
  totalRamBytes: number;
  /** Available RAM right now, or null if the native helper isn't built in. */
  freeRamMB: number | null;
  lowMemory: boolean;
  freeDiskMB: number;
};

const GIB = 1024 ** 3;
const MIB = 1024 ** 2;

/**
 * Android reports total RAM minus kernel/firmware reservations (a "4 GB" phone shows ~3.6 GiB).
 * Round up to the marketed size so manifest `minRamGB` values match what users know.
 */
export function marketedRamGB(totalBytes: number): number {
  return Math.ceil(totalBytes / GIB - 0.15);
}

export async function getDeviceSnapshot(): Promise<DeviceSnapshot> {
  const [mem, freeDisk] = await Promise.all([
    getMemoryInfo().catch(() => null),
    FileSystem.getFreeDiskStorageAsync().catch(() => 0),
  ]);
  const totalBytes = mem?.totalBytes ?? (await DeviceInfo.getTotalMemory());
  return {
    totalRamGB: marketedRamGB(totalBytes),
    totalRamBytes: totalBytes,
    freeRamMB: mem ? Math.round(mem.availBytes / MIB) : null,
    lowMemory: mem?.lowMemory ?? false,
    freeDiskMB: Math.round(freeDisk / MIB),
  };
}

export async function getFreeRamMB(): Promise<number | null> {
  const mem = await getMemoryInfo().catch(() => null);
  return mem ? Math.round(mem.availBytes / MIB) : null;
}
