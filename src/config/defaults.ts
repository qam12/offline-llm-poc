// Remote manifest location. Points at the copy in this repo; edit manifest/models.json and push to update.
export const MANIFEST_URL =
  'https://raw.githubusercontent.com/qam12/offline-llm-poc/main/manifest/models.json';

export const MANIFEST_TIMEOUT_MS = 8000;

export const DEFAULT_THREADS = 4;
export const DEFAULT_CONTEXT_TOKENS = 2048;
export const DEFAULT_TEMPERATURE = 0.7;
export const DEFAULT_TOP_P = 0.9;
export const DEFAULT_MAX_TOKENS = 512;

/** Disk space always left free so Android stays stable (PLAN §2). */
export const DISK_RESERVE_MB = 2048;

export const DEFAULT_SYSTEM_PROMPT =
  'You are a helpful assistant running fully offline on this phone. Answer concisely. ' +
  'You have no internet access and your knowledge may be out of date.';

export const MODELS_DIR_NAME = 'models';
