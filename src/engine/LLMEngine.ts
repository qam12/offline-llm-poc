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
};

export type LoadOptions = { contextTokens: number; threads: number };

export interface LLMEngine {
  load(modelPath: string, opts: LoadOptions): Promise<void>;
  unload(): Promise<void>;
  isLoaded(): boolean;
  chat(
    messages: ChatMessage[],
    params: GenParams,
    onToken: (t: string) => void,
  ): Promise<GenResult>;
  stop(): Promise<void>;
}
