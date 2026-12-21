import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radii, spacing } from '../theme';
import { IconButton } from './IconButton';

type Props = {
  modelName?: string;
  incognito: boolean;
  onMenu: () => void;
  onToggleIncognito: () => void;
};

export function TopBar({ modelName, incognito, onMenu, onToggleIncognito }: Props) {
  const a11yLabel = modelName
    ? `Model: ${modelName}, offline${incognito ? ', private chat' : ''}. Tap to choose model`
    : `No model${incognito ? ', private chat' : ''}. Tap to choose a model`;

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
        accessibilityLabel={a11yLabel}
      >
        <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">
          {modelName ?? 'No model'}
        </Text>
        <Text style={styles.subtitle} numberOfLines={1}>
          {incognito && <Text style={styles.incognitoText}>Private · </Text>}
          {modelName ? 'Offline' : 'Tap to choose a model'}
        </Text>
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
    flexDirection: 'column',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    marginHorizontal: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  pillIncognito: { borderWidth: 1, borderColor: colors.incognito },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  subtitle: { color: colors.muted, fontSize: 12, flexShrink: 0 },
  incognitoText: { color: colors.incognito },
  pressed: { opacity: 0.7 },
});
