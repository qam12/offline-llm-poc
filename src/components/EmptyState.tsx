import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radii } from '../theme';
import { Logo } from './Logo';

export function greeting(date = new Date()): string {
  const h = date.getHours();
  if (h < 5) return 'Good Evening';
  if (h < 12) return 'Good Morning';
  if (h < 17) return 'Good Afternoon';
  return 'Good Evening';
}

type Props = { name: string; hasModel: boolean; incognito: boolean };

export function EmptyState({ name, hasModel, incognito }: Props) {
  const trimmed = name.trim();
  return (
    <View style={styles.wrap}>
      <Logo />
      <Text style={styles.greeting}>
        {greeting()}
        {trimmed ? `, ${trimmed}` : ''}
      </Text>
      {incognito && (
        <Text style={styles.sub}>Private chat: nothing from this conversation is saved.</Text>
      )}
      {!hasModel && (
        <Pressable
          style={styles.cta}
          onPress={() => router.push('/models')}
          accessibilityRole="button"
        >
          <Text style={styles.ctaText}>Download a model to start</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 24 },
  greeting: { fontFamily: fonts.serif, color: colors.text, fontSize: 26, textAlign: 'center' },
  sub: { color: colors.incognito, fontSize: 13, textAlign: 'center' },
  cta: {
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: 18,
    paddingVertical: 10,
    marginTop: 8,
  },
  ctaText: { color: colors.onAccent, fontWeight: '600' },
});
