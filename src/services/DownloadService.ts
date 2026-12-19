import * as FileSystem from 'expo-file-system/legacy';

import { DISK_RESERVE_MB, MODELS_DIR_NAME } from '../config/defaults';
import { sha256File } from '../native/offlineNative';
import { isObject, readJSON, removeKey, writeJSON } from '../storage';
import type { ModelEntry } from '../types/manifest';

const MIB = 1024 ** 2;
const RESUME_KEY = (id: string) => `download.resume.${id}`;
const VERIFIED_KEY = 'models.verified';

export type DownloadProgress = { bytesWritten: number; bytesTotal: number };
export type ProgressFn = (p: DownloadProgress) => void;
export type DownloadOutcome = 'done' | 'paused' | 'cancelled';

export function modelsDir(): string {
  if (!FileSystem.documentDirectory) throw new Error('Document directory unavailable');
  return `${FileSystem.documentDirectory}${MODELS_DIR_NAME}/`;
}
export const modelPath = (id: string) => `${modelsDir()}${id}.gguf`;
const partPath = (id: string) => `${modelsDir()}${id}.gguf.part`;

async function ensureDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(modelsDir());
  if (!info.exists) await FileSystem.makeDirectoryAsync(modelsDir(), { intermediates: true });
}

// --- verification bookkeeping (SHA-256 is only computed once per file) ---

const isStringMap = (v: unknown): v is Record<string, string> =>
  isObject(v) && Object.values(v).every((x) => typeof x === 'string');

function verifiedMap(): Record<string, string> {
  return readJSON(VERIFIED_KEY, isStringMap) ?? {};
}
export function isVerified(model: ModelEntry): boolean {
  return verifiedMap()[model.id]?.toLowerCase() === model.sha256.toLowerCase();
}
function markVerified(id: string, sha: string | null): void {
  const map = verifiedMap();
  if (sha) map[id] = sha;
  else delete map[id];
  writeJSON(VERIFIED_KEY, map);
}

/** Hash the installed file; delete it on mismatch. Used after download and for adb-pushed files. */
export async function verifyInstalled(model: ModelEntry): Promise<boolean> {
  const sha = (await sha256File(modelPath(model.id))).toLowerCase();
  if (sha === model.sha256.toLowerCase()) {
    markVerified(model.id, sha);
    return true;
  }
  markVerified(model.id, null);
  await FileSystem.deleteAsync(modelPath(model.id), { idempotent: true });
  return false;
}

// --- installed files ---

export type InstalledFile = { id: string; sizeBytes: number };

/** Model ids with a complete .gguf in the models folder (downloaded or adb-pushed). */
export async function listInstalled(): Promise<InstalledFile[]> {
  await ensureDir();
  const names = await FileSystem.readDirectoryAsync(modelsDir());
  const out: InstalledFile[] = [];
  for (const name of names) {
    if (!name.endsWith('.gguf')) continue;
    const info = await FileSystem.getInfoAsync(modelsDir() + name);
    if (info.exists && !info.isDirectory) {
      out.push({ id: name.slice(0, -'.gguf'.length), sizeBytes: info.size });
    }
  }
  return out;
}

export async function deleteModel(id: string): Promise<void> {
  await cancelDownload(id);
  await FileSystem.deleteAsync(modelPath(id), { idempotent: true });
  markVerified(id, null);
}

// --- downloads ---

const active = new Map<string, FileSystem.DownloadResumable>();
const cancelled = new Set<string>();

const isPauseState = (v: unknown): v is FileSystem.DownloadPauseState =>
  isObject(v) && typeof v.url === 'string' && typeof v.fileUri === 'string';

export function hasResumableDownload(id: string): boolean {
  return readJSON(RESUME_KEY(id), isPauseState) !== undefined;
}

export async function checkDiskFor(model: ModelEntry): Promise<void> {
  const freeMB = (await FileSystem.getFreeDiskStorageAsync()) / MIB;
  const needMB = model.sizeMB * 1.2 + DISK_RESERVE_MB;
  if (freeMB < needMB) {
    throw new Error(
      `Not enough storage: need ${(needMB / 1024).toFixed(1)} GB free, have ${(freeMB / 1024).toFixed(1)} GB`,
    );
  }
}

/**
 * Start a new download or resume a paused one (also after an app restart).
 * Resolves 'done' only after the SHA-256 matched and the file was moved into place.
 */
export async function startDownload(
  model: ModelEntry,
  onProgress: ProgressFn,
  onVerifying: () => void,
): Promise<DownloadOutcome> {
  if (active.has(model.id)) throw new Error('Download already running');
  await ensureDir();
  cancelled.delete(model.id);

  const saved = readJSON(RESUME_KEY(model.id), isPauseState);
  if (!saved) await checkDiskFor(model);

  const cb = (d: FileSystem.DownloadProgressData) =>
    onProgress({
      bytesWritten: d.totalBytesWritten,
      bytesTotal:
        d.totalBytesExpectedToWrite > 0 ? d.totalBytesExpectedToWrite : model.sizeMB * MIB,
    });

  const task = saved
    ? FileSystem.createDownloadResumable(
        saved.url,
        saved.fileUri,
        saved.options,
        cb,
        saved.resumeData,
      )
    : FileSystem.createDownloadResumable(model.url, partPath(model.id), {}, cb);
  active.set(model.id, task);

  let result: FileSystem.FileSystemDownloadResult | undefined;
  try {
    result = saved ? await task.resumeAsync() : await task.downloadAsync();
  } finally {
    active.delete(model.id);
  }

  if (cancelled.has(model.id)) return 'cancelled';
  if (!result) return 'paused'; // pauseAsync() resolves the pending promise with undefined
  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(partPath(model.id), { idempotent: true });
    removeKey(RESUME_KEY(model.id));
    throw new Error(`Download failed (HTTP ${result.status})`);
  }

  removeKey(RESUME_KEY(model.id));
  onVerifying();
  const sha = (await sha256File(partPath(model.id))).toLowerCase();
  if (sha !== model.sha256.toLowerCase()) {
    await FileSystem.deleteAsync(partPath(model.id), { idempotent: true });
    throw new Error('Checksum (SHA-256) mismatch: the download is corrupt and was deleted.');
  }
  await FileSystem.deleteAsync(modelPath(model.id), { idempotent: true });
  await FileSystem.moveAsync({ from: partPath(model.id), to: modelPath(model.id) });
  markVerified(model.id, sha);
  return 'done';
}

export async function pauseDownload(id: string): Promise<void> {
  const task = active.get(id);
  if (!task) return;
  const state = await task.pauseAsync();
  writeJSON(RESUME_KEY(id), state);
}

export async function cancelDownload(id: string): Promise<void> {
  cancelled.add(id);
  const task = active.get(id);
  if (task) await task.pauseAsync().catch(() => undefined);
  removeKey(RESUME_KEY(id));
  await FileSystem.deleteAsync(partPath(id), { idempotent: true }).catch(() => undefined);
}

/** Persist resume data for running downloads (call when the app goes to background). */
export function saveRunningDownloads(): void {
  for (const [id, task] of active) {
    try {
      writeJSON(RESUME_KEY(id), task.savable());
    } catch {
      // ignore: worst case the download restarts from zero
    }
  }
}
