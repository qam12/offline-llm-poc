import { memo } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { Message } from '../stores/chatStore';
import { colors, radii, spacing } from '../theme';
import { FormattedText } from './FormattedText';
import { MessageActions } from './MessageActions';
import { MessageMetricsLine } from './MetricsOverlay';

type Props = {
  message: Message;
  isLast: boolean;
  isGenerating: boolean;
  showMetrics: boolean;
  loadingLabel?: string;
  onFeedback: (id: string, v: 'up' | 'down' | null) => void;
  onRegenerate: () => void;
};

export const MessageBubble = memo(function MessageBubble({
  message,
  isLast,
  isGenerating,
  showMetrics,
  loadingLabel,
  onFeedback,
  onRegenerate,
}: Props) {
  if (message.role === 'user') {
    return (
      <View style={styles.userRow}>
        <View style={styles.userBubble}>
          <Text style={styles.userText} selectable>
            {message.content}
          </Text>
        </View>
      </View>
    );
  }

  const waiting = message.pending && message.content.length === 0;
  return (
    <View style={styles.assistant}>
      {waiting ? (
        <View style={styles.waiting}>
          <ActivityIndicator size="small" color={colors.muted} />
          <Text style={styles.muted}>{loadingLabel ?? 'Thinking…'}</Text>
        </View>
      ) : (
        <FormattedText text={message.content} />
      )}
      {message.error && <Text style={styles.error}>{message.error}</Text>}
      {!message.pending && (
        <>
          {message.content.length > 0 && (
            <MessageActions
              message={message}
              canRegenerate={isLast && !isGenerating}
              onFeedback={(v) => onFeedback(message.id, v)}
              onRegenerate={onRegenerate}
            />
          )}
          {showMetrics && message.metrics && <MessageMetricsLine metrics={message.metrics} />}
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  userRow: { alignItems: 'flex-end', marginVertical: spacing.sm },
  userBubble: {
    backgroundColor: colors.userBubble,
    borderRadius: radii.bubble,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: '85%',
  },
  userText: { color: colors.text, fontSize: 15, lineHeight: 21 },
  assistant: { marginVertical: spacing.md },
  waiting: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.danger, fontSize: 13, marginTop: 6 },
});
