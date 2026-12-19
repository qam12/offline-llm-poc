import { MaterialCommunityIcons } from '@expo/vector-icons';
import { forwardRef, useImperativeHandle, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { colors, radii } from '../theme';
import { IconButton } from './IconButton';

export type ChatInputHandle = { setText: (t: string) => void };

type Props = {
  modelLabel: string;
  isGenerating: boolean;
  disabled: boolean;
  onSend: (text: string) => void;
  onStop: () => void;
  onNewChat: () => void;
  onPickModel: () => void;
};

export const ChatInput = forwardRef<ChatInputHandle, Props>(function ChatInput(
  { modelLabel, isGenerating, disabled, onSend, onStop, onNewChat, onPickModel },
  ref,
) {
  const [text, setText] = useState('');
  useImperativeHandle(ref, () => ({ setText }), []);

  const canSend = text.trim().length > 0 && !disabled;
  const submit = () => {
    if (!canSend) return;
    const t = text;
    setText('');
    onSend(t);
  };

  return (
    <View style={styles.card}>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="How can I help you today?"
        placeholderTextColor={colors.muted}
        multiline
        maxLength={4000}
        editable={!isGenerating}
      />
      <View style={styles.row}>
        <IconButton
          icon="plus"
          label="New chat"
          onPress={onNewChat}
          disabled={isGenerating}
          style={styles.round}
        />
        <View style={styles.spacer} />
        <Pressable
          onPress={onPickModel}
          style={styles.chip}
          accessibilityRole="button"
          accessibilityLabel="Switch model"
        >
          <Text style={styles.chipText} numberOfLines={1}>
            {modelLabel}
          </Text>
          <MaterialCommunityIcons name="chevron-down" size={16} color={colors.text} />
        </Pressable>
        {isGenerating ? (
          <Pressable
            onPress={onStop}
            style={styles.send}
            accessibilityRole="button"
            accessibilityLabel="Stop"
          >
            <MaterialCommunityIcons name="stop" size={20} color={colors.onAccent} />
          </Pressable>
        ) : (
          <Pressable
            onPress={submit}
            disabled={!canSend}
            style={[styles.send, !canSend && styles.sendDisabled]}
            accessibilityRole="button"
            accessibilityLabel="Send"
          >
            <MaterialCommunityIcons name="arrow-up" size={20} color={colors.onAccent} />
          </Pressable>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.composer,
    marginHorizontal: 12,
    marginBottom: 8,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    gap: 8,
  },
  input: { color: colors.text, fontSize: 15, maxHeight: 140, minHeight: 24, padding: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  round: { borderWidth: 1, borderColor: colors.border, borderRadius: 18 },
  spacer: { flex: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: 150, paddingHorizontal: 6 },
  chipText: { color: colors.text, fontSize: 14, flexShrink: 1 },
  send: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
});
