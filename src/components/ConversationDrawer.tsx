import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { DrawerContentComponentProps } from 'expo-router/drawer';
import { Alert, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useChat } from '../stores/chatStore';
import { colors, radii } from '../theme';
import { Logo } from './Logo';

export function ConversationDrawer({ navigation }: DrawerContentComponentProps) {
  const insets = useSafeAreaInsets();
  const index = useChat((s) => s.index);
  const currentId = useChat((s) => s.current?.id);
  const isGenerating = useChat((s) => s.isGenerating);
  const { newChat, open, remove } = useChat.getState();

  const go = (path: '/' | '/models' | '/settings' | '/eval') => {
    navigation.closeDrawer();
    router.navigate(path);
  };

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 8 }]}>
      <View style={styles.brand}>
        <Logo size={22} />
        <Text style={styles.brandText}>Offline LLM</Text>
      </View>

      <Pressable
        style={({ pressed }) => [styles.newChat, pressed && styles.pressed]}
        disabled={isGenerating}
        onPress={() => {
          newChat();
          go('/');
        }}
      >
        <MaterialCommunityIcons name="plus" size={18} color={colors.onAccent} />
        <Text style={styles.newChatText}>New chat</Text>
      </Pressable>

      <Text style={styles.section}>Recent</Text>
      <FlatList
        data={index}
        keyExtractor={(c) => c.id}
        style={styles.list}
        ListEmptyComponent={<Text style={styles.muted}>No saved chats yet.</Text>}
        renderItem={({ item }) => (
          <Pressable
            disabled={isGenerating}
            onPress={() => {
              open(item.id);
              go('/');
            }}
            onLongPress={() =>
              Alert.alert('Delete chat?', item.title, [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Delete', style: 'destructive', onPress: () => remove(item.id) },
              ])
            }
            style={({ pressed }) => [
              styles.item,
              item.id === currentId && styles.itemActive,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.itemText} numberOfLines={1}>
              {item.title}
            </Text>
            <Pressable
              hitSlop={8}
              onPress={() => remove(item.id)}
              accessibilityLabel={`Delete ${item.title}`}
            >
              <MaterialCommunityIcons name="trash-can-outline" size={16} color={colors.muted} />
            </Pressable>
          </Pressable>
        )}
      />

      <View style={styles.footer}>
        <FooterLink icon="cube-outline" label="Models" onPress={() => go('/models')} />
        <FooterLink icon="cog-outline" label="Settings" onPress={() => go('/settings')} />
        <FooterLink icon="speedometer" label="Evaluation" onPress={() => go('/eval')} />
      </View>
    </View>
  );
}

function FooterLink({
  icon,
  label,
  onPress,
}: {
  icon: 'cube-outline' | 'cog-outline' | 'speedometer';
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.footerItem, pressed && styles.pressed]}
    >
      <MaterialCommunityIcons name={icon} size={18} color={colors.text} />
      <Text style={styles.itemText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, paddingHorizontal: 14 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 16 },
  brandText: { color: colors.text, fontSize: 17, fontWeight: '600' },
  newChat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  newChatText: { color: colors.onAccent, fontWeight: '600' },
  section: { color: colors.muted, fontSize: 12, marginTop: 18, marginBottom: 6 },
  list: { flex: 1 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: radii.icon,
  },
  itemActive: { backgroundColor: colors.surface },
  itemText: { color: colors.text, fontSize: 14, flex: 1 },
  muted: { color: colors.muted, fontSize: 13, paddingHorizontal: 10 },
  pressed: { opacity: 0.6 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 8,
  },
  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    paddingHorizontal: 10,
  },
});
