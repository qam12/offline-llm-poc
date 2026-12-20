import { Drawer } from 'expo-router/drawer';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ConversationDrawer } from '../components/ConversationDrawer';
import { useAppLifecycle } from '../hooks/useAppLifecycle';
import { colors } from '../theme';

/**
 * The real root navigator. Kept out of app/_layout.tsx because importing the Drawer loads
 * Reanimated/Worklets native code, which must only happen after the native-build check passes.
 */
export function AppDrawer() {
  useAppLifecycle();

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Drawer
        drawerContent={(props) => <ConversationDrawer {...props} />}
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          sceneStyle: { backgroundColor: colors.bg },
          drawerStyle: { backgroundColor: colors.bg, width: 300 },
          swipeEdgeWidth: 40,
        }}
      >
        <Drawer.Screen name="index" options={{ headerShown: false, title: 'Chat' }} />
        <Drawer.Screen name="models" options={{ title: 'Models' }} />
        <Drawer.Screen name="settings" options={{ title: 'Settings' }} />
        <Drawer.Screen name="eval" options={{ title: 'Evaluation' }} />
      </Drawer>
      <StatusBar style="light" />
    </GestureHandlerRootView>
  );
}
