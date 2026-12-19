import { initLlama, type LlamaContext } from 'llama.rn';

import type {
  ChatMessage,
  GenParams,
  GenResult,
  LLMEngine,
  LoadOptions,
  LoadResult,
} from './LLMEngine';

const toFileUri = (path: string) => (path.startsWith('file://') ? path : `file://${path}`);

/** llama.cpp via llama.rn. The only file in the app that imports llama.rn. */
export class LlamaRnEngine implements LLMEngine {
  private ctx: LlamaContext | null = null;
  private path: string | null = null;
  private generating = false;
  private stopRequested = false;
  private loading: Promise<LoadResult> | null = null;

  async load(modelPath: string, opts: LoadOptions): Promise<LoadResult> {
    if (this.loading) await this.loading.catch(() => undefined);
    if (this.ctx && this.path === modelPath) return { loadTimeMs: 0 };
    await this.unload();

    const started = Date.now();
    this.loading = (async () => {
      const ctx = await initLlama(
        {
          model: toFileUri(modelPath),
          n_ctx: opts.contextTokens,
          n_threads: opts.threads,
          n_gpu_layers: 0, // CPU only (PLAN §2)
          use_mlock: false, // mlock on a 4 GB phone invites the low-memory killer
        },
        (percent) => opts.onProgress?.(percent / 100), // llama.rn reports 0..100
      );
      this.ctx = ctx;
      this.path = modelPath;
      return { loadTimeMs: Date.now() - started };
    })();

    try {
      return await this.loading;
    } finally {
      this.loading = null;
    }
  }

  async unload(): Promise<void> {
    const ctx = this.ctx;
    this.ctx = null;
    this.path = null;
    if (!ctx) return;
    if (this.generating) await ctx.stopCompletion().catch(() => undefined);
    await ctx.release();
  }

  isLoaded(): boolean {
    return this.ctx !== null;
  }

  loadedPath(): string | null {
    return this.path;
  }

  async chat(
    messages: ChatMessage[],
    params: GenParams,
    onToken: (t: string) => void,
  ): Promise<GenResult> {
    const ctx = this.ctx;
    if (!ctx) throw new Error('No model loaded');
    if (this.generating) throw new Error('Generation already running');

    this.generating = true;
    this.stopRequested = false;
    const started = Date.now();
    let firstTokenAt = 0;

    try {
      const res = await ctx.completion(
        {
          messages,
          jinja: true, // use the chat template embedded in the GGUF ("auto")
          enable_thinking: false, // reasoning models (Qwen3) are too slow to "think" on a phone CPU
          n_predict: params.maxTokens,
          temperature: params.temperature,
          top_p: params.topP,
          stop: params.stop && params.stop.length > 0 ? params.stop : undefined,
        },
        (data) => {
          if (!data.token) return;
          if (firstTokenAt === 0) firstTokenAt = Date.now();
          onToken(data.token);
        },
      );
      return {
        text: res.content || res.text,
        tokensGenerated: res.tokens_predicted,
        tokensPerSecond: res.timings?.predicted_per_second ?? 0,
        stoppedByUser: res.interrupted || this.stopRequested,
        timeToFirstTokenMs: firstTokenAt ? firstTokenAt - started : Date.now() - started,
        contextFull: res.context_full,
      };
    } finally {
      this.generating = false;
    }
  }

  async stop(): Promise<void> {
    if (!this.ctx || !this.generating) return;
    this.stopRequested = true;
    await this.ctx.stopCompletion();
  }

  async countTokens(text: string): Promise<number> {
    if (!this.ctx) return Math.ceil(text.length / 4);
    const res = await this.ctx.tokenize(text);
    return res.tokens.length;
  }
}
