import { MANIFEST_TIMEOUT_MS, MANIFEST_URL } from '../config/defaults';
import { storage } from '../storage';
import { parseManifest, type Manifest } from '../types/manifest';

import bundledManifestJson from '../../manifest/models.json';

const CACHE_KEY = 'manifest.cache';
const CACHE_TIME_KEY = 'manifest.cachedAt';

export type ManifestSource = 'remote' | 'cache' | 'bundled';
export type ManifestResult = { manifest: Manifest; source: ManifestSource; cachedAt?: number };

function bundled(): Manifest {
  const m = parseManifest(bundledManifestJson);
  if (!m) throw new Error('Bundled manifest/models.json is invalid');
  return m;
}

/** Last good manifest without touching the network: cache, else the copy shipped in the app. */
export function getCachedManifest(): ManifestResult {
  const raw = storage.getString(CACHE_KEY);
  if (raw) {
    try {
      const m = parseManifest(JSON.parse(raw));
      if (m) return { manifest: m, source: 'cache', cachedAt: storage.getNumber(CACHE_TIME_KEY) };
    } catch {
      // fall through to bundled
    }
  }
  return { manifest: bundled(), source: 'bundled' };
}

/** Fetch the remote manifest; on any failure (offline, timeout, bad JSON) fall back to the cache. */
export async function fetchManifest(): Promise<ManifestResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), MANIFEST_TIMEOUT_MS);
  try {
    const res = await fetch(MANIFEST_URL, {
      signal: controller.signal,
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (!res.ok) throw new Error(`Manifest HTTP ${res.status}`);
    const json: unknown = await res.json();
    const m = parseManifest(json);
    if (!m) throw new Error('Remote manifest is invalid');
    storage.set(CACHE_KEY, JSON.stringify(m));
    storage.set(CACHE_TIME_KEY, Date.now());
    return { manifest: m, source: 'remote', cachedAt: Date.now() };
  } catch {
    return getCachedManifest();
  } finally {
    clearTimeout(timer);
  }
}
