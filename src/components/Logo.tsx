import { StyleSheet, View } from 'react-native';

import { colors } from '../theme';

/** Simple original mark: a ring with an inner dot ("a model living on the device"). */
export function Logo({ size = 44 }: { size?: number }) {
  const ring = size;
  const inner = size * 0.36;
  return (
    <View
      style={[
        styles.ring,
        { width: ring, height: ring, borderRadius: ring / 2, borderWidth: size * 0.12 },
      ]}
      accessibilityLabel="Offline LLM logo"
    >
      <View
        style={{
          width: inner,
          height: inner,
          borderRadius: inner / 2,
          backgroundColor: colors.accent,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  ring: { borderColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
});
