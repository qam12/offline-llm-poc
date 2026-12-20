import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';

import type { Message } from '../stores/chatStore';
import { colors } from '../theme';
import { IconButton } from './IconButton';

type Props = {
  message: Message;
  canRegenerate: boolean;
  onFeedback: (v: 'up' | 'down' | null) => void;
  onRegenerate: () => void;
};

export function MessageActions({ message, canRegenerate, onFeedback, onRegenerate }: Props) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    // Imported on demand so a build without the clipboard module can't crash at startup.
    const Clipboard = await import('expo-clipboard');
    await Clipboard.setStringAsync(message.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };
  const toggle = (v: 'up' | 'down') => onFeedback(message.feedback === v ? null : v);

  return (
    <View style={styles.row}>
      <IconButton
        icon={copied ? 'check' : 'content-copy'}
        label="Copy"
        size={16}
        color={colors.muted}
        onPress={copy}
      />
      <IconButton
        icon={message.feedback === 'up' ? 'thumb-up' : 'thumb-up-outline'}
        label="Good answer"
        size={16}
        color={message.feedback === 'up' ? colors.text : colors.muted}
        onPress={() => toggle('up')}
      />
      <IconButton
        icon={message.feedback === 'down' ? 'thumb-down' : 'thumb-down-outline'}
        label="Bad answer"
        size={16}
        color={message.feedback === 'down' ? colors.text : colors.muted}
        onPress={() => toggle('down')}
      />
      <IconButton
        icon="export-variant"
        label="Share"
        size={16}
        color={colors.muted}
        onPress={() => void Share.share({ message: message.content })}
      />
      {canRegenerate && (
        <IconButton
          icon="refresh"
          label="Regenerate"
          size={16}
          color={colors.muted}
          onPress={onRegenerate}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 2, marginTop: 6, marginLeft: -6 },
});
