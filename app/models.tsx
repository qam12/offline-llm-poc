import { StyleSheet, Text, View } from 'react-native';

export default function ModelsScreen() {
  return (
    <View style={styles.container}>
      <Text>Model list and downloads: coming in Phase 3.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
