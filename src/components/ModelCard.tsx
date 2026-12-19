import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import type { Fit } from '../services/ModelSelector';
import type { DownloadState, InstalledInfo } from '../stores/modelStore';
import type { ModelEntry } from '../types/manifest';
import { colors, radii } from '../theme';

type Props = {
  model: ModelEntry;
  installed?: InstalledInfo;
  download?: DownloadState;
  fit: Fit;
  isActive: boolean;
  isBest: boolean;
  failed: boolean;
  busy: boolean;
  onDownload: () => void;
  onPause: () => void;
  onCancel: () => void;
  onDelete: () => void;
  onActivate: () => void;
  onRetry: () => void;
};

const mb = (bytes: number) => Math.round(bytes / 1024 ** 2);

export function ModelCard(p: Props) {
  const { model, installed, download, fit } = p;
  const progress =
    download && download.bytesTotal > 0
      ? Math.min(1, download.bytesWritten / download.bytesTotal)
      : 0;

  return (
    <View style={[styles.card, p.isActive && styles.active]}>
      <View style={styles.header}>
        <Text style={styles.name}>{model.name}</Text>
        {p.isActive && <Badge text="Active" tone="ok" />}
        {!p.isActive && p.isBest && <Badge text="Best for this phone" tone="ok" />}
      </View>
      <Text style={styles.meta}>
        {model.sizeMB} MB · needs {model.minRamGB} GB RAM · {model.license}
      </Text>

      <View style={styles.badges}>
        {!fit.ok && <Badge text={fit.reason} tone="warn" />}
        {p.failed && <Badge text="Failed to load on this phone" tone="warn" />}
        {installed && !installed.verified && <Badge text="Not verified yet" tone="muted" />}
      </View>

      {download && (
        <View style={styles.progressWrap}>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${progress * 100}%` }]} />
          </View>
          <Text style={styles.meta}>
            {download.status === 'verifying'
              ? 'Verifying SHA-256…'
              : download.status === 'error'
                ? download.error
                : `${download.status === 'paused' ? 'Paused · ' : ''}${mb(download.bytesWritten)} / ${
                    download.bytesTotal ? mb(download.bytesTotal) : model.sizeMB
                  } MB`}
          </Text>
        </View>
      )}

      <View style={styles.actions}>
        {installed ? (
          <>
            {!p.isActive && !p.failed && (
              <Button label="Use" primary disabled={p.busy} onPress={p.onActivate} />
            )}
            {p.failed && <Button label="Try again" onPress={p.onRetry} />}
            <Button
              label="Delete"
              disabled={p.busy && p.isActive}
              onPress={() =>
                Alert.alert(
                  'Delete model?',
                  `${model.name} (${model.sizeMB} MB) will be removed.`,
                  [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Delete', style: 'destructive', onPress: p.onDelete },
                  ],
                )
              }
            />
          </>
        ) : download?.status === 'downloading' ? (
          <>
            <Button label="Pause" onPress={p.onPause} />
            <Button label="Cancel" onPress={p.onCancel} />
          </>
        ) : download?.status === 'verifying' ? null : download?.status === 'paused' ? (
          <>
            <Button label="Resume" primary onPress={p.onDownload} />
            <Button label="Cancel" onPress={p.onCancel} />
          </>
        ) : (
          <Button
            label={download?.status === 'error' ? 'Retry download' : `Download ${model.sizeMB} MB`}
            primary
            disabled={!fit.ok}
            onPress={p.onDownload}
          />
        )}
      </View>
    </View>
  );
}

function Badge({ text, tone }: { text: string; tone: 'ok' | 'warn' | 'muted' }) {
  const color = tone === 'ok' ? colors.success : tone === 'warn' ? colors.warning : colors.muted;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{text}</Text>
    </View>
  );
}

function Button({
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
  card: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 14, gap: 6 },
  active: { borderWidth: 1, borderColor: colors.accent },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  name: { color: colors.text, fontSize: 16, fontWeight: '600' },
  meta: { color: colors.muted, fontSize: 12 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 },
  badgeText: { fontSize: 11 },
  progressWrap: { gap: 4, marginTop: 2 },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.surfaceHigh, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.accent },
  actions: { flexDirection: 'row', gap: 8, marginTop: 6 },
  btn: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  btnPrimary: { backgroundColor: colors.accent, borderColor: colors.accent },
  btnText: { color: colors.text, fontSize: 13 },
  btnTextPrimary: { color: colors.onAccent, fontWeight: '600' },
  dim: { opacity: 0.5 },
});
