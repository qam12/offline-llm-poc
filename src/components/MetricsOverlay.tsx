import { StyleSheet, Text, View } from 'react-native';

import type { MessageMetrics } from '../stores/chatStore';
import type { EngineState } from '../stores/modelStore';
import { colors } from '../theme';

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

/** Per-reply metrics shown under each assistant message. */
export function MessageMetricsLine({ metrics }: { metrics: MessageMetrics }) {
  const parts = [
    metrics.modelName,
    `${metrics.tokensPerSecond.toFixed(1)} tok/s`,
    `${metrics.tokens} tok`,
    `first token ${secs(metrics.timeToFirstTokenMs)}`,
  ];
  if (metrics.loadTimeMs) parts.push(`load ${secs(metrics.loadTimeMs)}`);
  if (metrics.stoppedByUser) parts.push('stopped');
  if (metrics.contextFull) parts.push('context full');
  if (metrics.droppedMessages > 0) parts.push(`${metrics.droppedMessages} old msgs trimmed`);
  return <Text style={styles.line}>{parts.join(' · ')}</Text>;
}

/** Small status strip for the active model (load progress / load time). */
export function EngineStatusStrip({
  state,
  modelName,
}: {
  state: EngineState;
  modelName?: string;
}) {
  if (state.status === 'idle' || state.status === 'ready') {
    if (state.status === 'ready' && state.loadTimeMs) {
      return (
        <View style={styles.strip}>
          <Text style={styles.line}>
            {modelName} loaded in {secs(state.loadTimeMs)}
          </Text>
        </View>
      );
    }
    return null;
  }
  const label =
    state.status === 'verifying'
      ? 'Checking model file…'
      : state.status === 'loading'
        ? `Loading model… ${Math.round(state.progress * 100)}%`
        : (state.error ?? 'Model error');
  return (
    <View style={styles.strip}>
      <Text style={[styles.line, state.status === 'error' && styles.error]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { color: colors.muted, fontSize: 11, marginTop: 4 },
  strip: { alignItems: 'center', paddingBottom: 4 },
  error: { color: colors.danger },
});
