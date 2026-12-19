import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useModels } from '../stores/modelStore';
import { colors, radii } from '../theme';

type Props = { visible: boolean; onClose: () => void; disabled: boolean };

/** Bottom sheet listing installed models; picking one makes it active. */
export function ModelPickerSheet({ visible, onClose, disabled }: Props) {
  const insets = useSafeAreaInsets();
  const manifest = useModels((s) => s.manifest);
  const installed = useModels((s) => s.installed);
  const activeId = useModels((s) => s.activeModelId);
  const failedIds = useModels((s) => s.failedIds);
  const setActive = useModels((s) => s.setActive);

  const models = manifest.models.filter((m) => installed[m.id]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.handle} />
        <Text style={styles.title}>Installed models</Text>
        {models.length === 0 && <Text style={styles.muted}>No models downloaded yet.</Text>}
        {models.map((m) => {
          const failed = failedIds.includes(m.id);
          return (
            <Pressable
              key={m.id}
              disabled={disabled}
              onPress={async () => {
                await setActive(m.id);
                onClose();
              }}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            >
              <View style={styles.flex}>
                <Text style={styles.name}>{m.name}</Text>
                <Text style={styles.muted}>
                  {m.sizeMB} MB{failed ? ' · failed on this phone' : ''}
                </Text>
              </View>
              {m.id === activeId && (
                <MaterialCommunityIcons name="check" size={20} color={colors.text} />
              )}
            </Pressable>
          );
        })}
        <Pressable
          style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          onPress={() => {
            onClose();
            router.push('/models');
          }}
        >
          <Text style={styles.link}>Manage models…</Text>
        </Pressable>
        {disabled && (
          <Text style={styles.muted}>Wait for the reply to finish to switch models.</Text>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.composer,
    borderTopRightRadius: radii.composer,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 4,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 8,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: '600', marginBottom: 4 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, gap: 8 },
  pressed: { opacity: 0.6 },
  flex: { flex: 1 },
  name: { color: colors.text, fontSize: 15 },
  muted: { color: colors.muted, fontSize: 12 },
  link: { color: colors.text, textDecorationLine: 'underline' },
});
