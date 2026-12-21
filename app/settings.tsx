import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useActiveModel, useModels } from '../src/stores/modelStore';
import { DEFAULT_SETTINGS, useSettings, type Settings } from '../src/stores/settingsStore';
import { colors, radii } from '../src/theme';

type NumKey = 'temperature' | 'topP' | 'maxTokens' | 'contextTokens' | 'threads';
type SamplingKey = 'temperature' | 'topP' | 'maxTokens';

const isSampling = (key: NumKey): key is SamplingKey =>
  key === 'temperature' || key === 'topP' || key === 'maxTokens';

const NUMERIC: {
  key: NumKey;
  label: string;
  min: number;
  max: number;
  step: number;
  hint: string;
  reload?: boolean;
}[] = [
  {
    key: 'temperature',
    label: 'Temperature',
    min: 0,
    max: 1.5,
    step: 0.1,
    hint: 'Higher = more creative, lower = more focused',
  },
  { key: 'topP', label: 'Top-p', min: 0.5, max: 1, step: 0.05, hint: 'Nucleus sampling cutoff' },
  {
    key: 'maxTokens',
    label: 'Max reply tokens',
    min: 64,
    max: 1024,
    step: 64,
    hint: 'Shorter replies keep the phone cooler',
  },
  {
    key: 'contextTokens',
    label: 'Context length',
    min: 512,
    max: 2048,
    step: 256,
    hint: 'More memory of the chat, more RAM. Reloads the model',
    reload: true,
  },
  {
    key: 'threads',
    label: 'CPU threads',
    min: 1,
    max: 8,
    step: 1,
    hint: '4 suits most phones (big cores only). Reloads the model',
    reload: true,
  },
];

const fmt = (key: NumKey, v: number) =>
  key === 'temperature' || key === 'topP' ? v.toFixed(2) : String(v);

export default function SettingsScreen() {
  const s = useSettings();
  const unload = useModels((m) => m.unload);
  const activeModel = useActiveModel();
  // While on, sampling comes from the active model's manifest defaults (see genParamsFor).
  const fromModel = s.useModelDefaults && !!activeModel;
  const shown = (key: NumKey): number =>
    fromModel && activeModel && isSampling(key) ? activeModel.defaultParams[key] : s[key];

  const setNum = (key: NumKey, value: number, reload?: boolean) => {
    const def = NUMERIC.find((n) => n.key === key);
    if (!def) return;
    const clamped = Math.min(def.max, Math.max(def.min, Math.round(value / def.step) * def.step));
    s.update({ [key]: Number(clamped.toFixed(2)) } as Partial<Settings>);
    if (reload) void unload(); // next message reloads with the new setting
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Section title="You">
        <Text style={styles.label}>Name for the greeting</Text>
        <TextInput
          style={styles.input}
          value={s.displayName}
          onChangeText={(displayName) => s.update({ displayName })}
          placeholder="Optional"
          placeholderTextColor={colors.muted}
          maxLength={40}
        />
      </Section>

      <Section title="Assistant">
        <Text style={styles.label}>System prompt</Text>
        <TextInput
          style={[styles.input, styles.multiline]}
          value={s.systemPrompt}
          onChangeText={(systemPrompt) => s.update({ systemPrompt })}
          multiline
          maxLength={2000}
        />
        <Pressable onPress={() => s.update({ systemPrompt: DEFAULT_SETTINGS.systemPrompt })}>
          <Text style={styles.link}>Restore default prompt</Text>
        </Pressable>
      </Section>

      <Section title="Generation">
        <ToggleRow
          label="Use each model's recommended settings"
          hint="From the model list. Turn off to set your own."
          value={s.useModelDefaults}
          onChange={(useModelDefaults) => s.update({ useModelDefaults })}
        />
        {NUMERIC.map((n) => {
          const locked = fromModel && isSampling(n.key);
          return (
            <View key={n.key} style={[styles.row, locked && styles.locked]}>
              <View style={styles.flex}>
                <Text style={styles.label}>{n.label}</Text>
                <Text style={styles.hint}>
                  {locked && activeModel ? `From ${activeModel.name}` : n.hint}
                </Text>
              </View>
              <Stepper
                value={fmt(n.key, shown(n.key))}
                disabled={locked}
                onMinus={() => setNum(n.key, s[n.key] - n.step, n.reload)}
                onPlus={() => setNum(n.key, s[n.key] + n.step, n.reload)}
              />
            </View>
          );
        })}
      </Section>

      <Section title="Display">
        <ToggleRow
          label="Show speed metrics"
          hint="Load time, tokens/s and time to first token under each reply"
          value={s.showMetrics}
          onChange={(showMetrics) => s.update({ showMetrics })}
        />
        <ToggleRow
          label="Show offline notice"
          hint="Reminder that small offline models can make mistakes"
          value={!s.disclaimerDismissed}
          onChange={(v) => s.update({ disclaimerDismissed: !v })}
        />
      </Section>

      <Section title="Debug">
        <ToggleRow
          label="Simulate load failure"
          hint="Next model load fails once, to test the automatic fallback to a smaller model"
          value={s.simulateLoadFailure}
          onChange={(simulateLoadFailure) => {
            s.update({ simulateLoadFailure });
            if (simulateLoadFailure) void unload();
          }}
        />
        <Pressable
          style={styles.reset}
          onPress={() =>
            Alert.alert(
              'Reset settings?',
              'Generation settings and system prompt go back to defaults.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Reset',
                  style: 'destructive',
                  onPress: () => {
                    s.reset();
                    void unload();
                  },
                },
              ],
            )
          }
        >
          <Text style={styles.resetText}>Reset to defaults</Text>
        </Pressable>
      </Section>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function Stepper({
  value,
  disabled,
  onMinus,
  onPlus,
}: {
  value: string;
  disabled?: boolean;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={styles.stepper}>
      <Pressable
        onPress={onMinus}
        disabled={disabled}
        style={styles.stepBtn}
        accessibilityLabel="Decrease"
        accessibilityState={{ disabled }}
      >
        <Text style={styles.stepText}>−</Text>
      </Pressable>
      <Text style={styles.stepValue}>{value}</Text>
      <Pressable
        onPress={onPlus}
        disabled={disabled}
        style={styles.stepBtn}
        accessibilityLabel="Increase"
        accessibilityState={{ disabled }}
      >
        <Text style={styles.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

function ToggleRow({
  label,
  hint,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.hint}>{hint}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ true: colors.success, false: colors.border }}
        thumbColor={colors.text}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 14, gap: 18, paddingBottom: 48 },
  section: { gap: 6 },
  sectionTitle: {
    color: colors.muted,
    fontSize: 12,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  flex: { flex: 1 },
  locked: { opacity: 0.45 },
  label: { color: colors.text, fontSize: 15 },
  hint: { color: colors.muted, fontSize: 12, marginTop: 2 },
  input: {
    color: colors.text,
    backgroundColor: colors.bg,
    borderRadius: radii.icon,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  link: { color: colors.text, textDecorationLine: 'underline', fontSize: 13 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: colors.text, fontSize: 18 },
  stepValue: {
    color: colors.text,
    minWidth: 48,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  reset: { paddingVertical: 6 },
  resetText: { color: colors.danger },
});
