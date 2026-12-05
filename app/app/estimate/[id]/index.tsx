import { useEffect, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { benchmarkFlags, computeTotals, formatMoney, formatQuoteNumber, listAssumptions, type Assumption } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { BottomActionBar, ACTION_BAR_HEIGHT } from '@/components/BottomActionBar';
import { LabourRow, MaterialRow, ScopeRow, SectionHeader } from '@/components/Rows';
import { TotalsCard } from '@/components/TotalsCard';
import { BenchmarkBanner } from '@/components/BenchmarkBanner';
import { AssumptionsStrip } from '@/components/AssumptionsStrip';
import { StatusPill } from '@/components/Badges';
import { Reveal } from '@/components/Reveal';
import { selectEstimate, selectJob, useEstimatesStore } from '@/store/estimatesStore';
import { useProfileStore } from '@/store/profileStore';
import { startPricing } from '@/pipeline/pricing';
import { pricingProgress } from '@/pipeline/pricingProgress';
import { selectQueued, usePricingProgressStore } from '@/store/pricingProgressStore';
import { color, radius, space } from '@/theme/tokens';

export default function Breakdown() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const e = useEstimatesStore(selectEstimate(id));
  const job = useEstimatesStore(selectJob(id));
  const setCollapseMode = useEstimatesStore((s) => s.setCollapseMode);
  const update = useEstimatesStore((s) => s.update);
  const profile = useProfileStore((s) => s.profile);
  const queued = usePricingProgressStore(selectQueued(id));

  // Resume pricing if the app was reopened mid-way.
  useEffect(() => {
    if (e && e.status === 'pricing' && e.materials.some((m) => m.pricingStatus === 'pending')) void startPricing(e.id, profile.region);
  }, [e?.id, e?.status, e?.parseVersion]); // eslint-disable-line react-hooks/exhaustive-deps

  const totals = useMemo(() => (e ? computeTotals(e) : null), [e]);
  const flags = useMemo(() => (e && totals ? benchmarkFlags(e, totals, profile) : []), [e, totals, profile]);
  const assumptions = useMemo(() => (e ? listAssumptions(e) : []), [e]);
  // Reachable mid-run via "Show breakdown anyway", so the quote button has to hold until the
  // total settles: markQuoted() freezes a QuoteSnapshot of the printed total, and the customer's
  // quote strips confidence, so a hint price sent early is indistinguishable from a real one.
  const pricing = useMemo(() => (e ? pricingProgress(e, queued) : null), [e, queued]);
  const stillPricing = !!e && e.status === 'pricing' && !!pricing && pricing.done < pricing.total;

  if (!e || !totals) return null;
  const edit = (kind: string, lineId?: string, field?: string) =>
    router.push(`/estimate/${id}/edit?kind=${kind}${lineId ? `&line=${lineId}` : ''}${field ? `&field=${field}` : ''}`);
  const onAssumption = (a: Assumption) => {
    if (a.target.kind === 'pricing') edit(a.target.field);
    else edit(a.target.kind, a.target.lineId, a.target.field);
  };

  let i = 0;
  return (
    <View style={{ flex: 1 }}>
      <Screen bottomInset={ACTION_BAR_HEIGHT} testID="breakdown-screen">
        <Reveal index={i++}>
          <Text variant="title" testID="job-title">{e.jobTitle}</Text>
          <Text variant="caption" tone="muted" style={{ marginTop: 2 }}>Private breakdown · tap any line to change it</Text>
        </Reveal>

        {job && job.status !== 'draft' && job.quoteNumber !== null && (
          <Reveal index={i++}>
            <Pressable onPress={() => router.push(`/estimate/${id}/job`)} style={styles.jobBanner} accessibilityRole="button" testID="job-banner">
              <View style={styles.bannerMain}>
                <View style={styles.bannerTitle}>
                  <Text variant="label">{formatQuoteNumber(job.quoteNumber)}</Text>
                  <StatusPill status={job.status} />
                </View>
                <Text variant="caption" tone="muted">
                  {job.status === 'quoted' ? 'Changes here go out the next time you share the quote.' : 'The customer has decided. Changes here won’t alter the quote they saw.'}
                </Text>
              </View>
              <Text variant="label" tone="accent">Open job</Text>
            </Pressable>
          </Reveal>
        )}

        <View style={{ marginTop: space.lg }}>
          <Reveal index={i++}>
            <TotalsCard
              estimate={e}
              totals={totals}
              onToggleCollapse={(single) => setCollapseMode(e.id, single ? 'single' : 'ranged')}
              onEditRate={() => edit('hourlyRate')}
              onEditMargin={() => edit('marginPct')}
            />
          </Reveal>
        </View>

        {flags.map((f) => (
          <Reveal key={f.kind} index={i++}>
            <BenchmarkBanner
              flag={f}
              applyLabel={f.suggested !== null ? (f.kind === 'rate_below_typical' ? `Use ${formatMoney(f.suggested, e.pricing.currency)}/h` : `Allow ${f.suggested} h`) : undefined}
              onApply={
                f.suggested === null
                  ? undefined
                  : () =>
                      update(e.id, (x) =>
                        f.kind === 'rate_below_typical'
                          ? { ...x, pricing: { ...x.pricing, hourlyRate: { value: f.suggested!, provenance: { kind: 'corrected', at: new Date().toISOString(), previous: x.pricing.hourlyRate.provenance } } } }
                          : { ...x, labour: x.labour.map((l, idx) => (idx === 0 ? { ...l, hours: { value: { low: f.suggested!, high: Math.max(f.suggested!, l.hours.value.high) }, provenance: { kind: 'corrected', at: new Date().toISOString(), previous: l.hours.provenance } } } : l)) },
                      )
              }
            />
          </Reveal>
        ))}

        <Reveal index={i++}>
          <AssumptionsStrip assumptions={assumptions} onPress={onAssumption} />
        </Reveal>

        <Reveal index={i++}>
          <SectionHeader title="Labour" right={<Button kind="ghost" label="Add" onPress={() => edit('labour')} testID="add-labour" />} />
        </Reveal>
        {e.labour.map((l) => (
          <Reveal key={l.id} index={i++}>
            <LabourRow line={l} estimate={e} onPress={() => edit('labour', l.id)} />
          </Reveal>
        ))}

        <Reveal index={i++}>
          <SectionHeader title="Materials" right={<Button kind="ghost" label="Add" onPress={() => edit('material')} testID="add-material" />} />
        </Reveal>
        {e.materials.map((m) => (
          <Reveal key={m.id} index={i++}>
            <MaterialRow line={m} currency={e.pricing.currency} onPress={() => edit('material', m.id)} />
          </Reveal>
        ))}

        <Reveal index={i++}>
          <SectionHeader title="Scope for the customer" right={<Button kind="ghost" label="Add" onPress={() => edit('scope')} testID="add-scope" />} />
        </Reveal>
        {e.scope.map((s) => (
          <Reveal key={s.id} index={i++}>
            <ScopeRow item={s} onPress={() => edit('scope', s.id)} />
          </Reveal>
        ))}
        <Reveal index={i++}>
          <View style={styles.summaryBox}>
            <Text variant="caption" tone="muted">Summary on the quote</Text>
            <Text variant="body" tone="soft" style={{ marginTop: 4 }}>{e.scopeSummary}</Text>
            <Button kind="ghost" label="Edit summary" onPress={() => edit('summary')} style={{ alignSelf: 'flex-start' }} testID="edit-summary" />
          </View>
        </Reveal>
      </Screen>
      <BottomActionBar>
        <Button
          label={stillPricing ? `Pricing ${pricing!.done} of ${pricing!.total}…` : 'Create customer quote'}
          size="lg"
          disabled={stillPricing}
          onPress={() => router.push(`/estimate/${id}/preview`)}
          testID="create-quote"
        />
      </BottomActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  summaryBox: { marginTop: space.md },
  jobBanner: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.lg, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface },
  bannerMain: { flex: 1, gap: 2 },
  bannerTitle: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
