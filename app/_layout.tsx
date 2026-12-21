import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { checkNativeBuild } from '../src/native/buildCheck';
import { colors } from '../src/theme';

// Checked once at startup, before anything that touches new native code is loaded.
const buildCheck = checkNativeBuild();

// Keep the native splash (logo on the theme background) up until the first screen has rendered,
// then fade into it. No-ops on an APK built before expo-splash-screen was added.
void SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 300, fade: true });

export default function RootLayout() {
  useEffect(() => {
    SplashScreen.hide();
  }, []);

  if (!buildCheck.ok) return <OutdatedBuild missing={buildCheck.missing} />;

  // Loaded lazily: the Drawer pulls in Reanimated/Worklets native code at import time.
  type AppDrawerModule = typeof import('../src/navigation/AppDrawer');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { AppDrawer } = require('../src/navigation/AppDrawer') as AppDrawerModule;
  return <AppDrawer />;
}

function OutdatedBuild({ missing }: { missing: string[] }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>App build is out of date</Text>
      <Text style={styles.text}>
        The JavaScript from Metro needs native code that this installed app doesn&apos;t have
        (missing: {missing.join(', ')}). Rebuild and reinstall the app once:
      </Text>
      <Text style={styles.code}>
        {
          'npx expo prebuild --platform android\ncd android && ./gradlew installDebug --max-workers=3'
        }
      </Text>
      <Text style={styles.text}>
        Then reopen the app with Metro running (npx expo start --dev-client --clear).
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 24, paddingTop: 80, gap: 14 },
  title: { color: colors.text, fontSize: 20, fontWeight: '600' },
  text: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  code: {
    color: colors.text,
    fontFamily: 'monospace',
    fontSize: 12,
    backgroundColor: colors.surface,
    padding: 12,
    borderRadius: 8,
  },
});
