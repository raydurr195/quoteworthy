import { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { buildQuoteModel, formatMoney, formatQuoteNumber, observationFrom, quoteDetail, renderQuoteHtml, type Estimate, type QuoteDetail } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Input } from '@/components/Inputs';
import { Chip } from '@/components/Chip';
import { BottomActionBar, ACTION_BAR_HEIGHT } from '@/components/BottomActionBar';
import { QuoteView } from '@/components/QuoteView';
import { selectEstimate, selectJob, useEstimatesStore } from '@/store/estimatesStore';
import { useProfileStore } from '@/store/profileStore';
import { useLearningStore } from '@/store/learningStore';
import { usePricesStore } from '@/store/pricesStore';
import { exportQuote } from '@/pdf/exportQuote';
import { color, radius, space } from '@/theme/tokens';

type Client = NonNullable<Estimate['client']>;
const emptyClient: Client = { name: '', address: '', contact: '' };

export default function Preview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const e = useEstimatesStore(selectEstimate(id));
  const job = useEstimatesStore(selectJob(id));
  const update = useEstimatesStore((s) => s.update);
  const markQuoted = useEstimatesStore((s) => s.markQuoted);
  const profile = useProfileStore((s) => s.profile);
  const record = usePricesStore((s) => s.record);
  const prefer = useLearningStore((s) => s.prefer);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [editingClient, setEditingClient] = useState(false);

  // Once the customer has decided, show and re-send exactly the quote they were sent.
  const frozen = job && job.snapshot && job.status !== 'draft' && job.status !== 'quoted' ? job.snapshot : null;
  const html = useMemo(() => {
    if (frozen) return renderQuoteHtml(frozen.estimate, { ...profile, business: frozen.business }, new Date(frozen.quotedAt), frozen.quoteNumber);
    return e ? renderQuoteHtml(e, profile, new Date(), job?.quoteNumber ?? null) : '';
  }, [e, profile, job?.quoteNumber, frozen]);
  if (!e) return null;

  const detail = quoteDetail(e);
  const setDetail = (next: QuoteDetail) => {
    if (next === detail) return;
    update(e.id, (x) => ({ ...x, pricing: { ...x.pricing, quoteDetail: next } }));
  };

  const client = e.client ?? emptyClient;
  const setClient = (patch: Partial<Client>) =>
    update(e.id, (x) => {
      const next = { ...(x.client ?? emptyClient), ...patch };
      return { ...x, client: next.name || next.address || next.contact ? next : null };
    });

  const share = async () => {
    setBusy(true);
    const firstShare = !job || job.status === 'draft';
    const quoteNumber = await markQuoted(e.id, profile);
    if (firstShare && quoteNumber !== null) {
      // Sending a quote is an implicit confirmation of the prices and quantities on it.
      for (const m of e.materials) {
        if (m.unitPrice && m.unitPrice.confidence !== 'low') {
          const sourceUrl = m.unitPrice.source.kind === 'lookup' ? m.unitPrice.source.sources[0]?.url ?? null : null;
          record(observationFrom({ material: m, region: profile.region, currency: profile.currency, unitPrice: m.unitPrice.value, source: 'quoted', sourceUrl, jobId: e.id }));
        }
        prefer({ material: m, jobType: e.jobType, quantity: m.quantity.value, implicit: true });
      }
    }
    const sent = useEstimatesStore.getState().jobs[e.id]?.snapshot;
    const sentHtml = sent ? renderQuoteHtml(sent.estimate, { ...profile, business: sent.business }, new Date(sent.quotedAt), sent.quoteNumber) : html;
    const reference = quoteNumber !== null ? `${formatQuoteNumber(quoteNumber)} ` : '';
    const res = await exportQuote(sentHtml, `${reference}${e.jobTitle} – estimate`);
    setBusy(false);
    const done = Platform.OS === 'web' ? 'Opened the print dialog. Choose “Save as PDF”.' : 'PDF ready.';
    if (!res.ok) setMsg(res.message);
    else if (quoteNumber === null) setMsg(`${done} The quote couldn’t be saved to your jobs, so try sharing again.`);
    else setMsg(`${done} Saved to your jobs as ${formatQuoteNumber(quoteNumber)}.`);
  };

  const total = frozen ? frozen.totalCents : buildQuoteModel(e, profile).total;
  const clientSummary = e.client ? [e.client.name, e.client.contact].filter(Boolean).join(' · ') || e.client.address : null;

  return (
    <View style={{ flex: 1 }}>
      <Screen scroll={false} padded={false} bottomInset={ACTION_BAR_HEIGHT} testID="preview-screen">
        <View style={styles.note}>
          <Text variant="caption" tone="muted">
            {frozen
              ? `Sent as ${formatQuoteNumber(frozen.quoteNumber)}. The customer has decided, so this quote stays as it was sent.`
              : `This is what the customer sees: no rate, margin or assumptions. Total ${formatMoney(total, e.pricing.currency)}.`}
          </Text>
        </View>
        {!frozen && (
          <>
            <View style={styles.detail}>
              <View style={styles.detailChips}>
                <Chip label="Itemized" selected={detail === 'itemized'} onPress={() => setDetail('itemized')} testID="detail-itemized" />
                <Chip label="Total only" selected={detail === 'summary'} onPress={() => setDetail('summary')} testID="detail-summary" />
              </View>
              <Text variant="caption" tone="muted">
                {detail === 'itemized'
                  ? 'Every line, with quantities and amounts.'
                  : 'Just the job description and the total — the same total, without the breakdown.'}
              </Text>
            </View>
            <View style={styles.client}>
              {editingClient ? (
                <View style={styles.clientForm}>
                  <Input value={client.name} onChangeText={(name) => setClient({ name })} placeholder="Client name" autoFocus testID="client-name" />
                  <Input value={client.address} onChangeText={(address) => setClient({ address })} placeholder="Address" testID="client-address" />
                  <Input value={client.contact} onChangeText={(contact) => setClient({ contact })} placeholder="Phone or email" autoCapitalize="none" testID="client-contact" />
                  <Button kind="ghost" label="Done" onPress={() => setEditingClient(false)} style={{ alignSelf: 'flex-end' }} testID="client-done" />
                </View>
              ) : (
                <Pressable onPress={() => setEditingClient(true)} style={styles.clientRow} accessibilityRole="button" testID="edit-client">
                  <View style={{ flex: 1 }}>
                    <Text variant="eyebrow" tone="muted">Prepared for</Text>
                    <Text variant="body" tone={clientSummary ? 'ink' : 'muted'} numberOfLines={1}>{clientSummary ?? 'Add the client (optional)'}</Text>
                  </View>
                  <Text variant="label" tone="accent">{clientSummary ? 'Edit' : 'Add'}</Text>
                </Pressable>
              )}
            </View>
          </>
        )}
        <QuoteView html={html} />
      </Screen>
      <BottomActionBar>
        {msg && (
          <View style={styles.msgRow}>
            <Text variant="caption" tone="muted" style={{ flex: 1 }} testID="share-message">{msg}</Text>
            {job && job.status !== 'draft' && <Button kind="ghost" label="Open job" onPress={() => router.push(`/estimate/${id}/job`)} testID="open-job" />}
          </View>
        )}
        <Button label={Platform.OS === 'web' ? 'Print or save PDF' : 'Share PDF'} size="lg" loading={busy} onPress={share} testID="share-pdf" />
        {/* The quote is where the export can strand you, and an installed PWA has no browser
            back button, so the way out lives in the thumb zone rather than only in the header. */}
        <Button kind="ghost" label="Back to the breakdown" onPress={() => (router.canGoBack() ? router.back() : router.replace(`/estimate/${id}`))} testID="back-to-breakdown" />
      </BottomActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: space.lg, paddingVertical: space.sm, backgroundColor: color.bg },
  client: { paddingHorizontal: space.lg, paddingBottom: space.sm, backgroundColor: color.bg },
  detail: { paddingHorizontal: space.lg, paddingBottom: space.sm, gap: space.xs, backgroundColor: color.bg },
  detailChips: { flexDirection: 'row', gap: space.sm },
  clientForm: { gap: space.sm },
  clientRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, padding: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: color.line, backgroundColor: color.surface },
  msgRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
