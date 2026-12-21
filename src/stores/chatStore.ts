import { create } from 'zustand';

import { engine, type ChatMessage } from '../engine';
import { toFriendlyError } from '../engine/errors';
import { trimToContext } from '../services/ContextTrimmer';
import { isObject, readJSON, removeKey, writeJSON } from '../storage';
import { findModel, useModels, type LoadCheck } from './modelStore';
import { genParamsFor, useSettings } from './settingsStore';

export type MessageMetrics = {
  modelId: string;
  modelName: string;
  tokens: number;
  tokensPerSecond: number;
  timeToFirstTokenMs: number;
  loadTimeMs?: number;
  stoppedByUser: boolean;
  contextFull: boolean;
  droppedMessages: number;
};

export type Message = {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  /** Assistant placeholder while the model loads / generates. */
  pending?: boolean;
  error?: string;
  metrics?: MessageMetrics;
  feedback?: 'up' | 'down' | null;
};

export type ConversationMeta = { id: string; title: string; updatedAt: number };
export type Conversation = ConversationMeta & { createdAt: number; messages: Message[] };

const INDEX_KEY = 'chat.index';
const CONV_KEY = (id: string) => `chat.conv.${id}`;
const FLUSH_MS = 50;

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const isMetaArray = (v: unknown): v is ConversationMeta[] =>
  Array.isArray(v) &&
  v.every((x) => isObject(x) && typeof x.id === 'string' && typeof x.title === 'string');
const isConversation = (v: unknown): v is Conversation =>
  isObject(v) && typeof v.id === 'string' && Array.isArray(v.messages);

export type SendResult = { started: true } | { started: false; check: LoadCheck };

type ChatState = {
  index: ConversationMeta[];
  current: Conversation | null;
  incognito: boolean;
  isGenerating: boolean;

  newChat: () => void;
  open: (id: string) => void;
  remove: (id: string) => void;
  toggleIncognito: () => void;
  send: (text: string, opts?: { allowLowMemory?: boolean }) => Promise<SendResult>;
  regenerate: (opts?: { allowLowMemory?: boolean }) => Promise<SendResult>;
  stop: () => Promise<void>;
  setFeedback: (messageId: string, value: 'up' | 'down' | null) => void;
};

export const useChat = create<ChatState>()((set, get) => {
  const persistCurrent = () => {
    const { current, incognito } = get();
    if (!current || incognito || current.messages.length === 0) return;
    writeJSON(CONV_KEY(current.id), {
      ...current,
      messages: current.messages.filter((m) => !m.pending),
    });
    const meta: ConversationMeta = {
      id: current.id,
      title: current.title,
      updatedAt: current.updatedAt,
    };
    const index = [meta, ...get().index.filter((c) => c.id !== current.id)];
    set({ index });
    writeJSON(INDEX_KEY, index);
  };

  const patchMessage = (id: string, patch: Partial<Message>) =>
    set((s) =>
      s.current
        ? {
            current: {
              ...s.current,
              updatedAt: Date.now(),
              messages: s.current.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)),
            },
          }
        : {},
    );

  const removeMessages = (ids: string[]) =>
    set((s) =>
      s.current
        ? {
            current: {
              ...s.current,
              messages: s.current.messages.filter((m) => !ids.includes(m.id)),
            },
          }
        : {},
    );

  /** Generates a reply into a new assistant message, using the conversation as context. */
  async function generate(allowLowMemory: boolean, rollbackIds: string[]): Promise<SendResult> {
    const assistantId = uid();
    set((s) => ({
      isGenerating: true,
      current: s.current && {
        ...s.current,
        messages: [
          ...s.current.messages,
          { id: assistantId, role: 'assistant', content: '', createdAt: Date.now(), pending: true },
        ],
      },
    }));

    const check = await useModels.getState().ensureLoaded({ allowLowMemory });
    if (!check.ok) {
      removeMessages([assistantId, ...rollbackIds]);
      set({ isGenerating: false });
      return { started: false, check };
    }

    const models = useModels.getState();
    const model = findModel(models.manifest, models.activeModelId);
    const settings = useSettings.getState();
    const gen = genParamsFor(model);
    const history: ChatMessage[] = (get().current?.messages ?? [])
      .filter((m) => m.id !== assistantId && !m.error && m.content.length > 0)
      .map((m) => ({ role: m.role, content: m.content }));

    let buffer = '';
    let shown = '';
    const timer = setInterval(() => {
      if (!buffer) return;
      shown += buffer;
      buffer = '';
      patchMessage(assistantId, { content: shown });
    }, FLUSH_MS);

    try {
      const contextTokens = Math.min(
        settings.contextTokens,
        model?.contextTokens ?? settings.contextTokens,
      );
      const { messages, dropped } = await trimToContext(
        settings.systemPrompt,
        history,
        contextTokens,
        gen.maxTokens,
        (t) => engine.countTokens(t),
      );
      const res = await engine.chat(
        messages,
        {
          temperature: gen.temperature,
          topP: gen.topP,
          maxTokens: gen.maxTokens,
          stop: model?.stopTokens,
        },
        (t) => {
          buffer += t;
        },
      );
      clearInterval(timer);
      const engineState = useModels.getState().engine;
      patchMessage(assistantId, {
        pending: false,
        content: (res.text || shown + buffer).trim(),
        metrics: {
          modelId: model?.id ?? 'unknown',
          modelName: model?.name ?? 'unknown',
          tokens: res.tokensGenerated,
          tokensPerSecond: res.tokensPerSecond,
          timeToFirstTokenMs: res.timeToFirstTokenMs,
          loadTimeMs: engineState.loadTimeMs,
          stoppedByUser: res.stoppedByUser,
          contextFull: res.contextFull,
          droppedMessages: dropped,
        },
      });
    } catch (e) {
      clearInterval(timer);
      const f = toFriendlyError(e);
      patchMessage(assistantId, {
        pending: false,
        content: (shown + buffer).trim(),
        error: `${f.title}: ${f.message}`,
      });
    } finally {
      set({ isGenerating: false });
      persistCurrent();
    }
    return { started: true };
  }

  return {
    index: readJSON(INDEX_KEY, isMetaArray) ?? [],
    current: null,
    incognito: false,
    isGenerating: false,

    newChat: () => {
      if (get().isGenerating) return;
      set({ current: null });
    },

    open: (id) => {
      if (get().isGenerating) return;
      const conv = readJSON(CONV_KEY(id), isConversation);
      if (conv) set({ current: conv, incognito: false });
      else {
        const index = get().index.filter((c) => c.id !== id);
        set({ index });
        writeJSON(INDEX_KEY, index);
      }
    },

    remove: (id) => {
      removeKey(CONV_KEY(id));
      const index = get().index.filter((c) => c.id !== id);
      writeJSON(INDEX_KEY, index);
      set((s) => ({ index, current: s.current?.id === id ? null : s.current }));
    },

    toggleIncognito: () => {
      if (get().isGenerating) return;
      // Switching mode always starts a fresh chat so private messages never get saved.
      set((s) => ({ incognito: !s.incognito, current: null }));
    },

    send: async (text, opts) => {
      const content = text.trim();
      if (!content || get().isGenerating) return { started: false, check: { ok: true } };

      const userMsg: Message = { id: uid(), role: 'user', content, createdAt: Date.now() };
      const now = Date.now();
      const existing = get().current;
      const created = !existing;
      set({
        current: existing
          ? { ...existing, updatedAt: now, messages: [...existing.messages, userMsg] }
          : {
              id: uid(),
              title: content.slice(0, 48),
              createdAt: now,
              updatedAt: now,
              messages: [userMsg],
            },
      });

      const result = await generate(opts?.allowLowMemory ?? false, [userMsg.id]);
      if (!result.started && created) set({ current: null });
      return result;
    },

    regenerate: async (opts) => {
      const conv = get().current;
      if (!conv || get().isGenerating) return { started: false, check: { ok: true } };
      const last = conv.messages[conv.messages.length - 1];
      if (last?.role === 'assistant') removeMessages([last.id]);
      const result = await generate(opts?.allowLowMemory ?? false, []);
      if (!result.started && last?.role === 'assistant') {
        // Put the old answer back if the model couldn't load.
        set((s) =>
          s.current ? { current: { ...s.current, messages: [...s.current.messages, last] } } : {},
        );
      }
      return result;
    },

    stop: async () => {
      await engine.stop();
    },

    setFeedback: (messageId, value) => {
      patchMessage(messageId, { feedback: value });
      persistCurrent();
    },
  };
});
