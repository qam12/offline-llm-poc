import { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ModelCard } from '../src/components/ModelCard';
import { hasNativeHelpers } from '../src/native/offlineNative';
import { checkFit, pickBestModel, type Fit } from '../src/services/ModelSelector';
import { useChat } from '../src/stores/chatStore';
import { useModels } from '../src/stores/modelStore';
import { colors, radii } from '../src/theme';

const gb = (mb: number) => (mb / 1024).toFixed(1);

export default function ModelsScreen() {
  const s = useModels();
  const isGenerating = useChat((c) => c.isGenerating);
  const [refreshing, setRefreshing] = useState(false);

  const installedIds = useMemo(() => new Set(Object.keys(s.installed)), [s.installed]);
  const failedIds = useMemo(() => new Set(s.failedIds), [s.failedIds]);
  const best = s.device
    ? pickBestModel(s.manifest.models, s.device, installedIds, failedIds)
    : undefined;

  const rows = useMemo(() => {
    const withFit = s.manifest.models.map((m) => ({
      model: m,
      fit: (s.device ? checkFit(m, s.device, installedIds.has(m.id)) : { ok: true }) as Fit,
    }));
    // Fitting models first (largest first), then the ones this phone can't run.
    return withFit.sort(
      (a, b) => Number(b.fit.ok) - Number(a.fit.ok) || b.model.sizeMB - a.model.sizeMB,
    );
  }, [s.manifest.models, s.device, installedIds]);

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([s.refreshManifest(), s.refreshDevice(), s.scanInstalled()]);
    setRefreshing(false);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.text} />
      }
    >
      <View style={styles.device}>
        <Text style={styles.deviceTitle}>This phone</Text>
        {s.device ? (
          <Text style={styles.muted}>
            {s.device.totalRamGB} GB RAM
            {s.device.freeRamMB !== null ? ` · ${gb(s.device.freeRamMB)} GB free now` : ''} ·{' '}
            {gb(s.device.freeDiskMB)} GB storage free
          </Text>
        ) : (
          <Text style={styles.muted}>Reading device info…</Text>
        )}
        <Text style={styles.muted}>
          Model list:{' '}
          {s.manifestSource === 'remote'
            ? 'up to date'
            : s.manifestSource === 'cache'
              ? 'saved copy (offline)'
              : 'built-in copy'}
          {' · pull down to refresh'}
        </Text>
        {!hasNativeHelpers && (
          <Text style={styles.warn}>
            Native helpers missing: rebuild the app to enable SHA-256 checks and free-RAM checks.
          </Text>
        )}
      </View>

      {rows.map(({ model, fit }) => (
        <ModelCard
          key={model.id}
          model={model}
          installed={s.installed[model.id]}
          download={s.downloads[model.id]}
          fit={fit}
          isActive={s.activeModelId === model.id}
          isBest={best?.id === model.id}
          failed={failedIds.has(model.id)}
          busy={isGenerating}
          onDownload={() => void s.download(model.id)}
          onPause={() => void s.pause(model.id)}
          onCancel={() => void s.cancel(model.id)}
          onDelete={() => void s.remove(model.id)}
          onActivate={() => void s.setActive(model.id)}
          onRetry={() => s.clearFailed(model.id)}
        />
      ))}

      <Text style={styles.footnote}>
        Downloads need internet once. Files are checked with SHA-256 before use. After that, chat
        works in airplane mode.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 14, gap: 12, paddingBottom: 40 },
  device: { backgroundColor: colors.surface, borderRadius: radii.card, padding: 14, gap: 4 },
  deviceTitle: { color: colors.text, fontWeight: '600', fontSize: 15 },
  muted: { color: colors.muted, fontSize: 12 },
  warn: { color: colors.warning, fontSize: 12 },
  footnote: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 4 },
});
