import { Link } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

export default function ChatScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Offline LLM</Text>
      <Text>Chat screen: coming in Phase 2.</Text>
      <Link href="/models" style={styles.link}>
        Models
      </Link>
      <Link href="/settings" style={styles.link}>
        Settings
      </Link>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  title: { fontSize: 22, fontWeight: '600' },
  link: { color: '#2563eb', fontSize: 16 },
});
