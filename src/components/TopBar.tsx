import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii } from '../theme';
import { IconButton } from './IconButton';

type Props = {
  modelName?: string;
  incognito: boolean;
  onMenu: () => void;
  onToggleIncognito: () => void;
};

export function TopBar({ modelName, incognito, onMenu, onToggleIncognito }: Props) {
  return (
    <View style={styles.bar}>
      <IconButton icon="menu" label="Open conversations" filled onPress={onMenu} />
      <Pressable
        onPress={() => router.push('/models')}
        style={({ pressed }) => [
          styles.pill,
          incognito && styles.pillIncognito,
          pressed && styles.pressed,
        ]}
        accessibilityRole="button"
        accessibilityLabel="Choose model"
      >
        {incognito && <Text style={[styles.pillText, styles.incognitoText]}>Private · </Text>}
        <Text style={styles.pillText} numberOfLines={1}>
          {modelName ?? 'No model'}
        </Text>
        <Text style={styles.pillText}> · </Text>
        <Text style={[styles.pillText, styles.link]}>{modelName ? 'Offline' : 'Choose'}</Text>
      </Pressable>
      <IconButton
        icon="incognito"
        label={incognito ? 'Leave private chat' : 'Start private chat'}
        filled
        color={incognito ? colors.incognito : colors.text}
        onPress={onToggleIncognito}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    maxWidth: '62%',
  },
  pillIncognito: { borderWidth: 1, borderColor: colors.incognito },
  pillText: { color: colors.text, fontSize: 14, flexShrink: 1 },
  incognitoText: { color: colors.incognito },
  link: { textDecorationLine: 'underline' },
  pressed: { opacity: 0.7 },
});
