import type { LLMEngine } from './LLMEngine';
import { LlamaRnEngine } from './LlamaRnEngine';

export * from './LLMEngine';

/** App-wide engine. Swap the runtime here (e.g. LiteRT-LM) without touching UI or stores. */
export const engine: LLMEngine = new LlamaRnEngine();
