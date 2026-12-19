import { useKeepAwake } from 'expo-keep-awake';
import { useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import {
  EVAL_PROMPTS,
  deviceInfo,
  reportFileName,
  runEval,
  runThermal,
  saveReport,
  summarizeEval,
  summarizeThermal,
  type EvalItemResult,
  type EvalReport,
  type ThermalSample,
} from '../src/services/EvalRunner';
import { useChat } from '../src/stores/chatStore';
import { useActiveModel, useModels } from '../src/stores/modelStore';
import { useSettings } from '../src/stores/settingsStore';
import { colors, radii } from '../src/theme';

const THERMAL_SECONDS = 5 * 60;

function KeepAwake() {
  useKeepAwake();
  return null;
}

export default function EvalScreen() {
  const model = useActiveModel();
  const ensureLoaded = useModels((s) => s.ensureLoaded);
  const engineState = useModels((s) => s.engine);
  const device = useModels((s) => s.device);
  const chatBusy = useChat((s) => s.isGenerating);

  const [running, setRunning] = useState<'eval' | 'thermal' | null>(null);
  const [items, setItems] = useState<EvalItemResult[]>([]);
  const [samples, setSamples] = useState<ThermalSample[]>([]);
  const [summary, setSummary] = useState<Record<string, number | string> | null>(null);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const start = async (kind: 'eval' | 'thermal') => {
    if (!model || running || chatBusy) return;
    const check = await ensureLoaded();
    if (!check.ok) {
      Alert.alert(
        'Model not ready',
        check.reason === 'error' ? check.message : 'Load a model in Models first.',
      );
      return;
    }
    const s = useSettings.getState();
    const params = {
      temperature: s.temperature,
      topP: s.topP,
      maxTokens: s.maxTokens,
      stop: model.stopTokens,
    };
    cancelRef.current = false;
    setRunning(kind);
    setItems([]);
    setSamples([]);
    setSummary(null);
    setSavedPath(null);
    const startedAt = new Date().toISOString();

    try {
      const base = {
        model: { id: model.id, name: model.name, sizeMB: model.sizeMB },
        device: await deviceInfo(device?.totalRamGB ?? 0),
        settings: {
          ...params,
          contextTokens: Math.min(s.contextTokens, model.contextTokens),
          threads: s.threads,
          systemPrompt: s.systemPrompt,
        },
        loadTimeMs: useModels.getState().engine.loadTimeMs,
        startedAt,
      };
      let report: EvalReport;
      if (kind === 'eval') {
        const results = await runEval(
          EVAL_PROMPTS,
          s.systemPrompt,
          params,
          (_, r) => setItems((prev) => [...prev, r]),
          () => cancelRef.current,
        );
        const sum = summarizeEval(results);
        report = { ...base, kind, items: results, summary: sum };
        setSummary(sum);
      } else {
        const result = await runThermal(
          THERMAL_SECONDS,
          { ...params, maxTokens: 256 },
          (x) => setSamples((prev) => [...prev, x]),
          () => cancelRef.current,
        );
        const sum = summarizeThermal(result);
        report = { ...base, kind, thermal: result, summary: sum };
        setSummary(sum);
      }
      setSavedPath(await saveReport(report, reportFileName(kind, model)));
    } catch (e) {
      Alert.alert('Test stopped', e instanceof Error ? e.message : String(e));
    } finally {
      setRunning(null);
    }
  };

  const shareReport = async () => {
    if (!summary) return;
    await Share.share({
      message: JSON.stringify({ model: model?.name, summary, items, thermal: samples }, null, 2),
    });
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {running && <KeepAwake />}
      <View style={styles.card}>
        <Text style={styles.title}>{model ? model.name : 'No active model'}</Text>
        <Text style={styles.muted}>
          {engineState.loadTimeMs
            ? `Load time ${(engineState.loadTimeMs / 1000).toFixed(1)} s · `
            : ''}
          Uses current Settings (temperature, max tokens, threads). Keep the app open; the screen
          stays on.
        </Text>
        <View style={styles.row}>
          <Btn
            label={`Run eval (${EVAL_PROMPTS.length} prompts)`}
            disabled={!model || !!running}
            onPress={() => start('eval')}
            primary
          />
          <Btn
            label="Thermal test (5 min)"
            disabled={!model || !!running}
            onPress={() => start('thermal')}
          />
        </View>
        {running && <Btn label="Cancel" onPress={() => (cancelRef.current = true)} />}
      </View>

      {summary && (
        <View style={styles.card}>
          <Text style={styles.title}>Summary</Text>
          {Object.entries(summary).map(([k, v]) => (
            <Text key={k} style={styles.mono}>
              {k}: {String(v)}
            </Text>
          ))}
          {savedPath && (
            <Text style={styles.muted}>Saved on phone: {savedPath.replace('file://', '')}</Text>
          )}
          <Text style={styles.muted}>Pull to the laptop with: scripts/pull-eval.sh</Text>
          <Btn label="Share results" onPress={shareReport} />
        </View>
      )}

      {running === 'eval' || items.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>
            Prompts {items.length}/{EVAL_PROMPTS.length}
          </Text>
          {items.map((r) => (
            <View key={r.id} style={styles.item}>
              <Text style={styles.itemHead}>
                {r.passed === null ? '•' : r.passed ? '✓' : '✗'} {r.id} · {r.tokensPerSecond} tok/s
                · TTFT {(r.timeToFirstTokenMs / 1000).toFixed(1)} s
              </Text>
              <Text style={styles.muted} numberOfLines={3}>
                {r.output}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {running === 'thermal' || samples.length > 0 ? (
        <View style={styles.card}>
          <Text style={styles.title}>Thermal samples</Text>
          {samples.map((x, i) => (
            <Text key={i} style={styles.mono}>
              {String(x.atSec).padStart(4)} s · {x.tokensPerSecond} tok/s · {x.tokens} tok
            </Text>
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

function Btn({
  label,
  onPress,
  primary,
  disabled,
}: {
  label: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        primary && styles.btnPrimary,
        (pressed || disabled) && styles.dim,
      ]}
    >
      <Text style={[styles.btnText, primary && styles.btnTextPrimary]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 14, gap: 12, paddingBottom: 48 },
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 14, gap: 8 },
  title: { color: colors.text, fontWeight: '600', fontSize: 15 },
  muted: { color: colors.muted, fontSize: 12 },
  mono: { color: colors.text, fontSize: 12, fontFamily: 'monospace' },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  item: { gap: 2, paddingVertical: 4 },
  itemHead: { color: colors.text, fontSize: 13 },
  btn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignSelf: 'flex-start',
  },
  btnPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  btnText: { color: colors.text, fontSize: 13 },
  btnTextPrimary: { color: colors.onAccent, fontWeight: '600' },
  dim: { opacity: 0.5 },
});
