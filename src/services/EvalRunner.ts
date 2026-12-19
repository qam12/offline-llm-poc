// Phase 6: fixed-prompt evaluation and thermal test, run through LLMEngine like the chat.
import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import DeviceInfo from 'react-native-device-info';

import { engine, type GenParams } from '../engine';
import type { ModelEntry } from '../types/manifest';

import promptsJson from '../../eval/prompts.json';

export type EvalPrompt = { id: string; category: string; prompt: string; expect: string[] };

export type EvalItemResult = {
  id: string;
  category: string;
  prompt: string;
  output: string;
  /** null when the prompt has no automatic check. */
  passed: boolean | null;
  tokens: number;
  tokensPerSecond: number;
  timeToFirstTokenMs: number;
  totalMs: number;
};

export type ThermalSample = { atSec: number; tokensPerSecond: number; tokens: number };

export type EvalReport = {
  kind: 'eval' | 'thermal';
  model: { id: string; name: string; sizeMB: number };
  device: { brand: string; model: string; os: string; totalRamGB: number };
  settings: GenParams & { contextTokens: number; threads: number; systemPrompt: string };
  loadTimeMs?: number;
  startedAt: string;
  items?: EvalItemResult[];
  thermal?: ThermalSample[];
  summary: Record<string, number | string>;
};

export const EVAL_PROMPTS: EvalPrompt[] = promptsJson.prompts;

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (n: number, d = 2) => Number(n.toFixed(d));

export function autoCheck(p: EvalPrompt, output: string): boolean | null {
  if (p.expect.length === 0) return null;
  const o = output.toLowerCase();
  return p.expect.some((e) => o.includes(e.toLowerCase()));
}

export async function deviceInfo(totalRamGB: number): Promise<EvalReport['device']> {
  return {
    brand: DeviceInfo.getBrand(),
    model: DeviceInfo.getModel(),
    os: `${Platform.OS} ${DeviceInfo.getSystemVersion()}`,
    totalRamGB,
  };
}

export async function runEval(
  prompts: EvalPrompt[],
  systemPrompt: string,
  params: GenParams,
  onItem: (index: number, result: EvalItemResult) => void,
  shouldCancel: () => boolean,
): Promise<EvalItemResult[]> {
  const results: EvalItemResult[] = [];
  for (let i = 0; i < prompts.length; i++) {
    if (shouldCancel()) break;
    const p = prompts[i];
    const started = Date.now();
    const res = await engine.chat(
      [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: p.prompt },
      ],
      params,
      () => undefined,
    );
    const item: EvalItemResult = {
      id: p.id,
      category: p.category,
      prompt: p.prompt,
      output: res.text.trim(),
      passed: autoCheck(p, res.text),
      tokens: res.tokensGenerated,
      tokensPerSecond: round(res.tokensPerSecond),
      timeToFirstTokenMs: res.timeToFirstTokenMs,
      totalMs: Date.now() - started,
    };
    results.push(item);
    onItem(i, item);
  }
  return results;
}

export function summarizeEval(items: EvalItemResult[]): Record<string, number> {
  const checked = items.filter((i) => i.passed !== null);
  return {
    prompts: items.length,
    autoChecked: checked.length,
    autoPassed: checked.filter((i) => i.passed).length,
    avgTokensPerSecond: round(avg(items.map((i) => i.tokensPerSecond))),
    avgTimeToFirstTokenMs: Math.round(avg(items.map((i) => i.timeToFirstTokenMs))),
    maxTimeToFirstTokenMs: Math.max(0, ...items.map((i) => i.timeToFirstTokenMs)),
  };
}

/** Continuous generation for `durationSec`, sampling speed per reply to show throttling. */
export async function runThermal(
  durationSec: number,
  params: GenParams,
  onSample: (s: ThermalSample) => void,
  shouldCancel: () => boolean,
): Promise<ThermalSample[]> {
  const samples: ThermalSample[] = [];
  const start = Date.now();
  while ((Date.now() - start) / 1000 < durationSec && !shouldCancel()) {
    const res = await engine.chat(
      [
        { role: 'system', content: 'You are a storyteller.' },
        { role: 'user', content: 'Tell a long, detailed story about a lighthouse keeper.' },
      ],
      params,
      () => undefined,
    );
    const s = {
      atSec: Math.round((Date.now() - start) / 1000),
      tokensPerSecond: round(res.tokensPerSecond),
      tokens: res.tokensGenerated,
    };
    samples.push(s);
    onSample(s);
  }
  return samples;
}

export function summarizeThermal(samples: ThermalSample[]): Record<string, number> {
  if (samples.length === 0) return { samples: 0 };
  const firstN = samples.slice(0, Math.min(3, samples.length));
  const lastN = samples.slice(-Math.min(3, samples.length));
  const start = avg(firstN.map((s) => s.tokensPerSecond));
  const end = avg(lastN.map((s) => s.tokensPerSecond));
  return {
    samples: samples.length,
    durationSec: samples[samples.length - 1].atSec,
    startTokensPerSecond: round(start),
    endTokensPerSecond: round(end),
    slowdownPercent: start > 0 ? round(((start - end) / start) * 100, 1) : 0,
  };
}

export function reportFileName(kind: EvalReport['kind'], model: ModelEntry): string {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const device = DeviceInfo.getModel().replace(/[^a-zA-Z0-9]+/g, '-');
  return `${kind}-${model.id}-${device}-${stamp}.json`;
}

/** Saves to <documents>/eval/ (pull with scripts/pull-eval.sh). Returns the file URI. */
export async function saveReport(report: EvalReport, fileName: string): Promise<string> {
  const dir = `${FileSystem.documentDirectory}eval/`;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => undefined);
  const uri = dir + fileName;
  await FileSystem.writeAsStringAsync(uri, JSON.stringify(report, null, 2));
  return uri;
}
