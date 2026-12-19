export type ChatTemplate = 'auto' | 'chatml' | 'llama3' | 'gemma';

export type ModelEntry = {
  id: string;
  name: string;
  url: string;
  sha256: string;
  sizeMB: number;
  minRamGB: number;
  minFreeRamMB: number;
  contextTokens: number;
  chatTemplate: ChatTemplate;
  stopTokens: string[];
  defaultParams: { temperature: number; topP: number; maxTokens: number };
  license: string;
  recommended: boolean;
};

export type Manifest = {
  version: number;
  updatedAt: string;
  models: ModelEntry[];
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const TEMPLATES: readonly string[] = ['auto', 'chatml', 'llama3', 'gemma'];

export function isModelEntry(v: unknown): v is ModelEntry {
  if (!isRecord(v)) return false;
  const p = v.defaultParams;
  return (
    isStr(v.id) &&
    isStr(v.name) &&
    isStr(v.url) &&
    v.url.startsWith('https://') &&
    isStr(v.sha256) &&
    /^[0-9a-f]{64}$/i.test(v.sha256) &&
    isNum(v.sizeMB) &&
    isNum(v.minRamGB) &&
    isNum(v.minFreeRamMB) &&
    isNum(v.contextTokens) &&
    isStr(v.chatTemplate) &&
    TEMPLATES.includes(v.chatTemplate) &&
    Array.isArray(v.stopTokens) &&
    v.stopTokens.every(isStr) &&
    isRecord(p) &&
    isNum(p.temperature) &&
    isNum(p.topP) &&
    isNum(p.maxTokens) &&
    isStr(v.license) &&
    typeof v.recommended === 'boolean'
  );
}

/** Accepts a manifest and drops individual invalid model entries instead of rejecting everything. */
export function parseManifest(v: unknown): Manifest | undefined {
  if (!isRecord(v) || !isNum(v.version) || !Array.isArray(v.models)) return undefined;
  const models = v.models.filter(isModelEntry);
  if (models.length === 0) return undefined;
  return { version: v.version, updatedAt: isStr(v.updatedAt) ? v.updatedAt : '', models };
}

export const isManifest = (v: unknown): v is Manifest => parseManifest(v) !== undefined;
