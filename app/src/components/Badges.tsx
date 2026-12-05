import { StyleSheet, View } from 'react-native';
import type { Confidence, JobStatus, PriceSource, Provenance, Staleness } from '@estimate/shared';
import { STATUS_LABEL } from '@/jobs/display';
import { color, radius, space } from '@/theme/tokens';
import { Text } from './Text';

/** Quiet when stated; loud when the app decided. */
export function ProvenanceBadge({ provenance, compact }: { provenance: Provenance; compact?: boolean }) {
  switch (provenance.kind) {
    case 'assumed':
    case 'preference':
      return (
        <View style={[styles.chip, styles.assumed]} testID="provenance-badge-assumed" accessibilityLabel="Assumed by the app">
          <Text variant="caption" tone="assumed" style={styles.chipText}>
            {provenance.kind === 'preference' ? 'your usual' : 'assumed'}
          </Text>
        </View>
      );
    case 'answered':
      return (
        <View style={[styles.chip, styles.answered]} testID="provenance-badge-answered">
          <Text variant="caption" tone="accent" style={styles.chipText}>from your answer</Text>
        </View>
      );
    case 'corrected':
      return (
        <View style={[styles.chip, styles.corrected]} testID="provenance-badge-corrected">
          <Text variant="caption" tone="accent" style={styles.chipText}>✓ edited</Text>
        </View>
      );
    default:
      return compact ? null : <View testID="provenance-badge-stated" />;
  }
}

const confColor: Record<Confidence, string> = { high: color.highConf, medium: color.medConf, low: color.lowConf };
const confLabel: Record<Confidence, string> = { high: 'looked up', medium: 'one source', low: 'estimated' };
const memoryLabel = { corrected: 'your price', lookup: 'looked up earlier', quoted: 'from a past quote' } as const;

export function confidenceLabel(confidence: Confidence, source?: PriceSource): string {
  if (source?.kind === 'memory') return memoryLabel[source.origin];
  if (source?.kind === 'user') return 'your price';
  if (source?.kind === 'lookup' && confidence === 'medium' && source.sources.length >= 2) return 'prices vary';
  return confLabel[confidence];
}

export function ConfidenceDot({ confidence, source, label = true }: { confidence: Confidence; source?: PriceSource; label?: boolean }) {
  return (
    <View style={styles.confRow} testID={`confidence-${confidence}`} accessibilityLabel={`Price confidence ${confidence}`}>
      <View style={[styles.dot, { backgroundColor: confColor[confidence] }]} />
      {label && (
        <Text variant="caption" tone={confidence === 'low' ? 'lowConf' : 'muted'}>
          {confidenceLabel(confidence, source)}
        </Text>
      )}
    </View>
  );
}

const stalenessLook: Record<Staleness, { label: string; tone: 'accent' | 'assumed' | 'warn'; background: string }> = {
  fresh: { label: 'fresh', tone: 'accent', background: color.accentTint },
  aging: { label: 'aging', tone: 'assumed', background: color.assumedTint },
  stale: { label: 'stale', tone: 'warn', background: color.warnTint },
};

/** How current a remembered price is; aging and stale prices get looked up again. */
export function StalenessChip({ staleness }: { staleness: Staleness }) {
  const look = stalenessLook[staleness];
  return (
    <View style={[styles.chip, { backgroundColor: look.background }]} testID={`staleness-${staleness}`} accessibilityLabel={`Price is ${look.label}`}>
      <Text variant="caption" tone={look.tone} style={styles.chipText}>{look.label}</Text>
    </View>
  );
}

const statusLook: Record<JobStatus, { tone: 'muted' | 'lowConf' | 'accent' | 'danger' | 'assumed'; background: string }> = {
  draft: { tone: 'muted', background: color.surfaceAlt },
  quoted: { tone: 'lowConf', background: color.lowConfTint },
  accepted: { tone: 'accent', background: color.accentTint },
  rejected: { tone: 'danger', background: color.dangerTint },
  no_response: { tone: 'assumed', background: color.assumedTint },
};

/** Where a job stands: draft, quoted, won, lost or no reply. */
export function StatusPill({ status }: { status: JobStatus }) {
  const look = statusLook[status];
  return (
    <View style={[styles.chip, { backgroundColor: look.background }]} testID={`status-${status}`} accessibilityLabel={`Job status: ${STATUS_LABEL[status]}`}>
      <Text variant="caption" tone={look.tone} style={styles.chipText}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: { paddingHorizontal: space.sm, paddingVertical: 2, borderRadius: radius.pill, alignSelf: 'flex-start' },
  chipText: { fontWeight: '600' },
  assumed: { backgroundColor: color.assumedTint },
  answered: { backgroundColor: color.accentTint },
  corrected: { backgroundColor: color.accentTint },
  confRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
