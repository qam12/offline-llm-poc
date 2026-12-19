// Runtime-agnostic inference interface. UI and stores depend only on this file;
// concrete runtimes (e.g. LlamaRnEngine) implement it.

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type GenParams = {
  temperature: number;
  topP: number;
  maxTokens: number;
  stop?: string[];
};

export type GenResult = {
  text: string;
  tokensGenerated: number;
  tokensPerSecond: number;
  stoppedByUser: boolean;
  /** Milliseconds from chat() call to the first streamed token. */
  timeToFirstTokenMs: number;
  /** True when generation ended because the context window filled up. */
  contextFull: boolean;
};

export type LoadOptions = {
  contextTokens: number;
  threads: number;
  /** 0..1 */
  onProgress?: (fraction: number) => void;
};

export type LoadResult = { loadTimeMs: number };

export interface LLMEngine {
  load(modelPath: string, opts: LoadOptions): Promise<LoadResult>;
  unload(): Promise<void>;
  isLoaded(): boolean;
  /** Path of the loaded model, or null. */
  loadedPath(): string | null;
  chat(
    messages: ChatMessage[],
    params: GenParams,
    onToken: (t: string) => void,
  ): Promise<GenResult>;
  stop(): Promise<void>;
  /** Token count of a text with the loaded model's tokenizer. */
  countTokens(text: string): Promise<number>;
}
