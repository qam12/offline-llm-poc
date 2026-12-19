// Pure model-selection logic (PLAN §7). No I/O here so it is easy to reason about and test.
import { DISK_RESERVE_MB } from '../config/defaults';
import type { ModelEntry } from '../types/manifest';
import type { DeviceSnapshot } from './DeviceService';

export type Fit = { ok: true } | { ok: false; reason: string };

/** Can this device run (and, if not installed, store) the model? */
export function checkFit(model: ModelEntry, device: DeviceSnapshot, installed: boolean): Fit {
  if (model.minRamGB > device.totalRamGB) {
    return { ok: false, reason: `Needs ${model.minRamGB} GB RAM` };
  }
  if (!installed && model.sizeMB * 1.2 + DISK_RESERVE_MB > device.freeDiskMB) {
    const needGB = ((model.sizeMB * 1.2 + DISK_RESERVE_MB) / 1024).toFixed(1);
    return { ok: false, reason: `Needs ${needGB} GB free storage` };
  }
  return { ok: true };
}

const bySizeDesc = (a: ModelEntry, b: ModelEntry) => b.sizeMB - a.sizeMB;

/**
 * Best model for this device: largest fitting "recommended" model, else largest fitting model.
 * Models that failed to load on this device are skipped.
 */
export function pickBestModel(
  models: ModelEntry[],
  device: DeviceSnapshot,
  installedIds: ReadonlySet<string>,
  failedIds: ReadonlySet<string>,
): ModelEntry | undefined {
  const candidates = models
    .filter((m) => !failedIds.has(m.id) && checkFit(m, device, installedIds.has(m.id)).ok)
    .sort(bySizeDesc);
  return candidates.find((m) => m.recommended) ?? candidates[0];
}

/** Best installed model to use right now (for auto-activation and fallback). */
export function pickBestInstalled(
  models: ModelEntry[],
  device: DeviceSnapshot,
  installedIds: ReadonlySet<string>,
  failedIds: ReadonlySet<string>,
): ModelEntry | undefined {
  const installed = models.filter((m) => installedIds.has(m.id));
  return pickBestModel(installed, device, installedIds, failedIds);
}

/** Next smaller installed model than `current` that isn't marked failed. */
export function nextSmallerInstalled(
  current: ModelEntry,
  models: ModelEntry[],
  installedIds: ReadonlySet<string>,
  failedIds: ReadonlySet<string>,
): ModelEntry | undefined {
  return models
    .filter(
      (m) =>
        m.id !== current.id &&
        installedIds.has(m.id) &&
        !failedIds.has(m.id) &&
        m.sizeMB < current.sizeMB,
    )
    .sort(bySizeDesc)[0];
}
