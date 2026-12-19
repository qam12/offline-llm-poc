import type { ChatMessage } from '../engine';

/** Rough per-message overhead of chat-template tokens (role markers, separators). */
const TEMPLATE_OVERHEAD = 8;

/**
 * Keeps the system prompt plus the newest messages that fit in `contextTokens - maxTokens`
 * (room is reserved for the reply). The newest message is always kept.
 */
export async function trimToContext(
  system: string,
  history: ChatMessage[],
  contextTokens: number,
  maxTokens: number,
  countTokens: (text: string) => Promise<number>,
): Promise<{ messages: ChatMessage[]; dropped: number }> {
  const budget = Math.max(256, contextTokens - maxTokens);
  let used = (await countTokens(system)) + TEMPLATE_OVERHEAD;

  const kept: ChatMessage[] = [];
  for (let i = history.length - 1; i >= 0; i--) {
    const msg = history[i];
    const cost = (await countTokens(msg.content)) + TEMPLATE_OVERHEAD;
    if (kept.length > 0 && used + cost > budget) break;
    used += cost;
    kept.unshift(msg);
  }

  // A conversation should not start with an orphaned assistant turn.
  while (kept.length > 1 && kept[0].role === 'assistant') kept.shift();

  return {
    messages: [{ role: 'system', content: system }, ...kept],
    dropped: history.length - kept.length,
  };
}
