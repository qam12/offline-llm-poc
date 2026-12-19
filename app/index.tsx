import { useNavigation } from 'expo-router';
import type { DrawerNavigationProp } from 'expo-router/drawer';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, FlatList, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Banner } from '../src/components/Banner';
import { ChatInput, type ChatInputHandle } from '../src/components/ChatInput';
import { EmptyState } from '../src/components/EmptyState';
import { MessageBubble } from '../src/components/MessageBubble';
import { EngineStatusStrip } from '../src/components/MetricsOverlay';
import { ModelPickerSheet } from '../src/components/ModelPickerSheet';
import { TopBar } from '../src/components/TopBar';
import { useChat, type Message, type SendResult } from '../src/stores/chatStore';
import { useActiveModel, useModels } from '../src/stores/modelStore';
import { useSettings } from '../src/stores/settingsStore';
import { colors } from '../src/theme';

type DrawerNav = DrawerNavigationProp<Record<string, object | undefined>>;

type LoadResultCtx = {
  /** Text to put back in the composer if the message couldn't be sent (null for regenerate). */
  text: string | null;
  retry: (allowLowMemory: boolean) => Promise<SendResult>;
  input: ChatInputHandle | null;
  setActive: (id: string) => Promise<void>;
};

/** Shows the right prompt when the model can't load; retries the action if the user agrees. */
function handleLoadResult(result: SendResult, ctx: LoadResultCtx): void {
  if (result.started) return;
  const { text, retry, input, setActive } = ctx;
  if (text) input?.setText(text);
  const check = result.check;
  if (check.ok) return;

  if (check.reason === 'noModel') {
    Alert.alert('No model yet', 'Download a model in Models first. It needs internet once.');
    return;
  }
  if (check.reason === 'error') {
    Alert.alert(check.title, check.message);
    return;
  }

  const again = async (allowLowMemory: boolean) => {
    if (text) input?.setText('');
    handleLoadResult(await retry(allowLowMemory), ctx);
  };
  const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] = [
    { text: 'Cancel', style: 'cancel' },
  ];
  const alt = check.alternative;
  if (alt) {
    buttons.push({
      text: `Use ${alt.name}`,
      onPress: async () => {
        await setActive(alt.id);
        await again(false);
      },
    });
  }
  buttons.push({ text: 'Load anyway', onPress: () => void again(true) });
  Alert.alert(
    'Low free memory',
    `Only ${check.freeMB} MB RAM is free; this model needs about ${check.needMB} MB. Close other apps, use a smaller model, or try anyway (Android may close the app).`,
    buttons,
  );
}

export default function ChatScreen() {
  const navigation = useNavigation<DrawerNav>();
  const inputRef = useRef<ChatInputHandle>(null);
  const listRef = useRef<FlatList<Message>>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const current = useChat((s) => s.current);
  const incognito = useChat((s) => s.incognito);
  const isGenerating = useChat((s) => s.isGenerating);
  const { send, stop, regenerate, newChat, toggleIncognito, setFeedback } = useChat.getState();

  const activeModel = useActiveModel();
  const installed = useModels((s) => s.installed);
  const engineState = useModels((s) => s.engine);
  const notice = useModels((s) => s.notice);
  const dismissNotice = useModels((s) => s.dismissNotice);
  const setActive = useModels((s) => s.setActive);

  const displayName = useSettings((s) => s.displayName);
  const showMetrics = useSettings((s) => s.showMetrics);
  const disclaimerDismissed = useSettings((s) => s.disclaimerDismissed);
  const updateSettings = useSettings((s) => s.update);

  const hasModel = !!activeModel && !!installed[activeModel.id];
  const messages = useMemo(() => current?.messages ?? [], [current?.messages]);

  const onSend = useCallback(
    async (text: string) => {
      const retry = (allowLowMemory: boolean) => useChat.getState().send(text, { allowLowMemory });
      handleLoadResult(await send(text), { text, retry, input: inputRef.current, setActive });
    },
    [send, setActive],
  );

  const onRegenerate = useCallback(async () => {
    const retry = (allowLowMemory: boolean) => useChat.getState().regenerate({ allowLowMemory });
    handleLoadResult(await regenerate(), { text: null, retry, input: inputRef.current, setActive });
  }, [regenerate, setActive]);

  // Keep the newest message in view while streaming.
  useEffect(() => {
    if (messages.length > 0) listRef.current?.scrollToEnd({ animated: false });
  }, [messages]);

  const loadingLabel =
    engineState.status === 'loading'
      ? `Loading ${activeModel?.name ?? 'model'}… ${Math.round(engineState.progress * 100)}%`
      : engineState.status === 'verifying'
        ? 'Checking model file…'
        : undefined;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <TopBar
        modelName={hasModel ? activeModel?.name : undefined}
        incognito={incognito}
        onMenu={() => navigation.openDrawer()}
        onToggleIncognito={toggleIncognito}
      />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        {messages.length === 0 ? (
          <EmptyState name={displayName} hasModel={hasModel} incognito={incognito} />
        ) : (
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            contentContainerStyle={styles.list}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item, index }) => (
              <MessageBubble
                message={item}
                isLast={index === messages.length - 1}
                isGenerating={isGenerating}
                showMetrics={showMetrics}
                loadingLabel={loadingLabel}
                onFeedback={setFeedback}
                onRegenerate={onRegenerate}
              />
            )}
          />
        )}

        {notice && <Banner text={notice} tone="warning" onClose={dismissNotice} />}
        {!disclaimerDismissed && (
          <Banner
            text="Runs fully offline on this phone. Small models can make mistakes and know nothing after their training date."
            onClose={() => updateSettings({ disclaimerDismissed: true })}
          />
        )}
        {showMetrics && hasModel && (
          <EngineStatusStrip state={engineState} modelName={activeModel?.name} />
        )}
        <ChatInput
          ref={inputRef}
          modelLabel={hasModel ? (activeModel?.name ?? 'Model') : 'Choose model'}
          isGenerating={isGenerating}
          disabled={false}
          onSend={onSend}
          onStop={() => void stop()}
          onNewChat={newChat}
          onPickModel={() => setPickerOpen(true)}
        />
      </KeyboardAvoidingView>
      <ModelPickerSheet
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        disabled={isGenerating}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  list: { paddingHorizontal: 16, paddingBottom: 8 },
});
