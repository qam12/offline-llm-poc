import { StyleSheet, Text, View } from 'react-native';

import { colors, radii } from '../theme';
import { IconButton } from './IconButton';

type Props = { text: string; tone?: 'info' | 'warning'; onClose: () => void };

export function Banner({ text, tone = 'info', onClose }: Props) {
  return (
    <View style={[styles.wrap, tone === 'warning' && styles.warning]}>
      <Text style={styles.text}>{text}</Text>
      <IconButton icon="close" label="Dismiss" size={16} color={colors.muted} onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 12,
    marginBottom: 6,
    paddingLeft: 12,
    paddingVertical: 6,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  warning: { borderWidth: 1, borderColor: colors.warning },
  text: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 17 },
});
