import { useEffect } from 'react';
import { AppState } from 'react-native';

import { saveRunningDownloads } from '../services/DownloadService';
import { useChat } from '../stores/chatStore';
import { useModels } from '../stores/modelStore';

/** Short trips out of the app (share sheet, notification shade) shouldn't force a model reload. */
const UNLOAD_AFTER_MS = 10_000;

/**
 * Startup + background handling (PLAN Phase 4):
 * - init: crash detection, device scan, installed models, manifest refresh
 * - background: persist download resume data; after 10 s stop generation and unload the model
 * - foreground: refresh device info and reload the active model if it was unloaded
 */
export function useAppLifecycle(): void {
  useEffect(() => {
    void useModels.getState().init();

    let unloadTimer: ReturnType<typeof setTimeout> | null = null;
    let unloaded = false;

    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') {
        saveRunningDownloads();
        if (unloadTimer) clearTimeout(unloadTimer);
        unloadTimer = setTimeout(() => {
          unloadTimer = null;
          void (async () => {
            if (useChat.getState().isGenerating) await useChat.getState().stop();
            await useModels.getState().unload();
            unloaded = true;
          })();
        }, UNLOAD_AFTER_MS);
      } else if (next === 'active') {
        if (unloadTimer) {
          clearTimeout(unloadTimer);
          unloadTimer = null;
        }
        void (async () => {
          const models = useModels.getState();
          await models.refreshDevice();
          if (unloaded && models.activeModelId && models.installed[models.activeModelId]) {
            unloaded = false;
            await models.ensureLoaded();
          }
        })();
      }
    });
    return () => {
      if (unloadTimer) clearTimeout(unloadTimer);
      sub.remove();
    };
  }, []);
}
