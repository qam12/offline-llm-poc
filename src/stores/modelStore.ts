import { create } from 'zustand';
import { persist } from 'zustand/middleware';

import { engine } from '../engine';
import { toFriendlyError } from '../engine/errors';
import { hasNativeHelpers } from '../native/offlineNative';
import { getDeviceSnapshot, getFreeRamMB, type DeviceSnapshot } from '../services/DeviceService';
import * as Downloads from '../services/DownloadService';
import { fetchManifest, getCachedManifest, type ManifestSource } from '../services/ManifestService';
import { nextSmallerInstalled, pickBestInstalled } from '../services/ModelSelector';
import { storage } from '../storage';
import type { Manifest, ModelEntry } from '../types/manifest';
import { mmkvJSONStorage } from './persist';
import { useSettings } from './settingsStore';

/** Set right before a model load and cleared after; still set on startup = the app died loading. */
const LOADING_FLAG_KEY = 'engine.loadingModelId';

export type DownloadState = {
  status: 'downloading' | 'paused' | 'verifying' | 'error';
  bytesWritten: number;
  bytesTotal: number;
  error?: string;
};

const EMPTY_DOWNLOAD: DownloadState = { status: 'downloading', bytesWritten: 0, bytesTotal: 0 };

export type EngineState = {
  status: 'idle' | 'verifying' | 'loading' | 'ready' | 'error';
  modelId: string | null;
  progress: number;
  loadTimeMs?: number;
  error?: string;
};

export type InstalledInfo = { sizeBytes: number; verified: boolean };

export type LoadCheck =
  | { ok: true; notice?: string }
  | { ok: false; reason: 'noModel' }
  | { ok: false; reason: 'lowMemory'; freeMB: number; needMB: number; alternative?: ModelEntry }
  | { ok: false; reason: 'error'; title: string; message: string };

type ModelState = {
  manifest: Manifest;
  manifestSource: ManifestSource;
  device: DeviceSnapshot | null;
  installed: Record<string, InstalledInfo>;
  downloads: Record<string, DownloadState>;
  activeModelId: string | null;
  failedIds: string[];
  engine: EngineState;
  notice: string | null;
  initialized: boolean;

  init: () => Promise<void>;
  refreshManifest: () => Promise<void>;
  refreshDevice: () => Promise<void>;
  scanInstalled: () => Promise<void>;
  setActive: (id: string) => Promise<void>;
  download: (id: string) => Promise<void>;
  pause: (id: string) => Promise<void>;
  cancel: (id: string) => Promise<void>;
  remove: (id: string) => Promise<void>;
  clearFailed: (id: string) => void;
  dismissNotice: () => void;
  ensureLoaded: (opts?: { allowLowMemory?: boolean }) => Promise<LoadCheck>;
  unload: () => Promise<void>;
};

export const findModel = (manifest: Manifest, id: string | null) =>
  id ? manifest.models.find((m) => m.id === id) : undefined;

const installedSet = (s: Pick<ModelState, 'installed'>) => new Set(Object.keys(s.installed));
const failedSet = (s: Pick<ModelState, 'failedIds'>) => new Set(s.failedIds);

let loadPromise: Promise<LoadCheck> | null = null;

export const useModels = create<ModelState>()(
  persist(
    (set, get) => {
      const setDownload = (id: string, patch: Partial<DownloadState> | null) =>
        set((s) => {
          const downloads = { ...s.downloads };
          if (patch === null) delete downloads[id];
          else downloads[id] = { ...EMPTY_DOWNLOAD, ...downloads[id], ...patch };
          return { downloads };
        });

      const markFailed = (id: string) =>
        set((s) => ({ failedIds: s.failedIds.includes(id) ? s.failedIds : [...s.failedIds, id] }));

      /** Pick the best installed model if the active one is missing or failed. */
      const autoSelect = () => {
        const s = get();
        const active = findModel(s.manifest, s.activeModelId);
        const usable =
          active && s.installed[active.id] && !s.failedIds.includes(active.id) ? active : undefined;
        if (usable || !s.device) return;
        const best = pickBestInstalled(s.manifest.models, s.device, installedSet(s), failedSet(s));
        set({ activeModelId: best?.id ?? null });
      };

      async function loadActive(allowLowMemory: boolean): Promise<LoadCheck> {
        const s = get();
        const model = findModel(s.manifest, s.activeModelId);
        if (!model || !s.installed[model.id]) return { ok: false, reason: 'noModel' };

        const path = Downloads.modelPath(model.id);
        if (engine.isLoaded() && engine.loadedPath() === path) return { ok: true };

        // Verify adb-pushed / unverified files once.
        if (!s.installed[model.id].verified && hasNativeHelpers) {
          set({ engine: { status: 'verifying', modelId: model.id, progress: 0 } });
          const ok = await Downloads.verifyInstalled(model).catch(() => false);
          if (!ok) {
            await get().scanInstalled();
            set({ engine: { status: 'error', modelId: model.id, progress: 0, error: 'corrupt' } });
            return {
              ok: false,
              reason: 'error',
              title: 'Model file is damaged',
              message: `${model.name} failed its checksum and was deleted. Download it again.`,
            };
          }
          set((st) => ({
            installed: {
              ...st.installed,
              [model.id]: { ...st.installed[model.id], verified: true },
            },
          }));
        }

        // Free-RAM guard (PLAN §7 step 5).
        const freeMB = await getFreeRamMB();
        if (!allowLowMemory && freeMB !== null && freeMB < model.minFreeRamMB) {
          const alternative = nextSmallerInstalled(
            model,
            s.manifest.models,
            installedSet(s),
            failedSet(s),
          );
          return {
            ok: false,
            reason: 'lowMemory',
            freeMB,
            needMB: model.minFreeRamMB,
            alternative,
          };
        }

        const settings = useSettings.getState();
        set({ engine: { status: 'loading', modelId: model.id, progress: 0 } });
        storage.set(LOADING_FLAG_KEY, model.id);
        try {
          if (settings.simulateLoadFailure) {
            useSettings.getState().update({ simulateLoadFailure: false });
            throw new Error('Simulated load failure (Settings → Debug)');
          }
          const { loadTimeMs } = await engine.load(path, {
            contextTokens: Math.min(settings.contextTokens, model.contextTokens),
            threads: settings.threads,
            onProgress: (p) => set((st) => ({ engine: { ...st.engine, progress: p } })),
          });
          storage.remove(LOADING_FLAG_KEY);
          set({ engine: { status: 'ready', modelId: model.id, progress: 1, loadTimeMs } });
          return { ok: true };
        } catch (e) {
          storage.remove(LOADING_FLAG_KEY);
          const friendly = toFriendlyError(e);
          markFailed(model.id);
          const st = get();
          const fallback = nextSmallerInstalled(
            model,
            st.manifest.models,
            installedSet(st),
            failedSet(st),
          );
          if (fallback) {
            set({ activeModelId: fallback.id });
            const notice = `${model.name} failed to load (${friendly.title.toLowerCase()}). Switched to ${fallback.name}.`;
            set({ notice });
            const retry = await loadActive(allowLowMemory);
            return retry.ok ? { ok: true, notice } : retry;
          }
          set({
            engine: { status: 'error', modelId: model.id, progress: 0, error: friendly.message },
          });
          return { ok: false, reason: 'error', title: friendly.title, message: friendly.message };
        }
      }

      return {
        manifest: getCachedManifest().manifest,
        manifestSource: getCachedManifest().source,
        device: null,
        installed: {},
        downloads: {},
        activeModelId: null,
        failedIds: [],
        engine: { status: 'idle', modelId: null, progress: 0 },
        notice: null,
        initialized: false,

        init: async () => {
          if (get().initialized) return;
          set({ initialized: true });

          // Crash during the previous load? (PLAN §7 step 6)
          const crashedId = storage.getString(LOADING_FLAG_KEY);
          if (crashedId) {
            storage.remove(LOADING_FLAG_KEY);
            markFailed(crashedId);
            const crashed = findModel(get().manifest, crashedId);
            set({
              notice: `${crashed?.name ?? crashedId} crashed the app while loading, so it is marked as not working on this phone. A smaller model will be used.`,
            });
          }

          await Promise.all([get().refreshDevice(), get().scanInstalled()]);
          // Paused downloads from a previous session.
          for (const m of get().manifest.models) {
            if (!get().installed[m.id] && Downloads.hasResumableDownload(m.id)) {
              setDownload(m.id, { status: 'paused' });
            }
          }
          autoSelect();
          void get().refreshManifest();
        },

        refreshManifest: async () => {
          const res = await fetchManifest();
          set({ manifest: res.manifest, manifestSource: res.source });
          autoSelect();
        },

        refreshDevice: async () => {
          const device = await getDeviceSnapshot().catch(() => null);
          if (device) set({ device });
        },

        scanInstalled: async () => {
          const files = await Downloads.listInstalled().catch(() => []);
          const models = get().manifest.models;
          const installed: Record<string, InstalledInfo> = {};
          for (const f of files) {
            const m = models.find((x) => x.id === f.id);
            installed[f.id] = {
              sizeBytes: f.sizeBytes,
              verified: m ? Downloads.isVerified(m) : false,
            };
          }
          set({ installed });
        },

        setActive: async (id) => {
          if (get().activeModelId === id) return;
          set({ activeModelId: id });
          if (engine.isLoaded()) {
            await engine.unload();
            set({ engine: { status: 'idle', modelId: null, progress: 0 } });
          }
        },

        download: async (id) => {
          const model = findModel(get().manifest, id);
          if (!model) return;
          setDownload(id, { status: 'downloading', error: undefined });
          let lastUpdate = 0;
          try {
            const outcome = await Downloads.startDownload(
              model,
              (p) => {
                const now = Date.now();
                if (now - lastUpdate < 300) return;
                lastUpdate = now;
                setDownload(id, { bytesWritten: p.bytesWritten, bytesTotal: p.bytesTotal });
              },
              () => setDownload(id, { status: 'verifying' }),
            );
            if (outcome === 'paused') setDownload(id, { status: 'paused' });
            else setDownload(id, null);
            if (outcome === 'done') {
              await get().scanInstalled();
              await get().refreshDevice();
              autoSelect();
            }
          } catch (e) {
            setDownload(id, { status: 'error', error: toFriendlyError(e).message });
          }
        },

        pause: async (id) => {
          await Downloads.pauseDownload(id);
          setDownload(id, { status: 'paused' });
        },

        cancel: async (id) => {
          await Downloads.cancelDownload(id);
          setDownload(id, null);
        },

        remove: async (id) => {
          if (engine.loadedPath() === Downloads.modelPath(id)) {
            await engine.unload();
            set({ engine: { status: 'idle', modelId: null, progress: 0 } });
          }
          await Downloads.deleteModel(id);
          if (get().activeModelId === id) set({ activeModelId: null });
          await get().scanInstalled();
          await get().refreshDevice();
          autoSelect();
        },

        clearFailed: (id) => set((s) => ({ failedIds: s.failedIds.filter((x) => x !== id) })),
        dismissNotice: () => set({ notice: null }),

        ensureLoaded: async (opts) => {
          if (loadPromise) return loadPromise;
          loadPromise = loadActive(opts?.allowLowMemory ?? false).finally(() => {
            loadPromise = null;
          });
          return loadPromise;
        },

        unload: async () => {
          if (loadPromise) await loadPromise.catch(() => undefined);
          await engine.unload();
          set({ engine: { status: 'idle', modelId: null, progress: 0 } });
        },
      };
    },
    {
      name: 'models',
      storage: mmkvJSONStorage,
      version: 1,
      partialize: (s) => ({ activeModelId: s.activeModelId, failedIds: s.failedIds }),
    },
  ),
);

export const useActiveModel = () => useModels((s) => findModel(s.manifest, s.activeModelId));
