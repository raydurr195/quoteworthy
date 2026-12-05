import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CURRENCY_SYMBOL, REJECTION_REASONS, actualsComparison, canSetStatus, formatHours, formatMoney, formatMoneyRange, formatQuoteNumber, parseMoney, renderQuoteHtml,
  type JobActuals, type JobMeta, type JobStatus, type QuoteSnapshot, type RejectionReason,
} from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { Field, Input } from '@/components/Inputs';
import { OptionButton } from '@/components/OptionButton';
import { QuoteView } from '@/components/QuoteView';
import { StatusPill } from '@/components/Badges';
import { REJECTION_LABEL } from '@/jobs/display';
import { selectEstimate, selectJob, useEstimatesStore } from '@/store/estimatesStore';
import { useProfileStore } from '@/store/profileStore';
import { color, radius, space } from '@/theme/tokens';

const DECISIONS: { status: JobStatus; label: string }[] = [
  { status: 'accepted', label: 'Won it' },
  { status: 'rejected', label: 'Lost it' },
  { status: 'no_response', label: 'No reply' },
];

const today = (): string => new Date().toISOString().slice(0, 10);
const quarterHours = (h: number): number => Math.round(h * 4) / 4;

export default function Job() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const e = useEstimatesStore(selectEstimate(id));
  const job = useEstimatesStore(selectJob(id));
  const setStatus = useEstimatesStore((s) => s.setStatus);
  const setRejection = useEstimatesStore((s) => s.setRejection);
  const setActuals = useEstimatesStore((s) => s.setActuals);
  const remove = useEstimatesStore((s) => s.remove);
  const profile = useProfileStore((s) => s.profile);
  const [showQuote, setShowQuote] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  if (!e || !job) return null;

  const snapshot = job.snapshot;
  const decided = job.status === 'accepted' || job.status === 'rejected' || job.status === 'no_response';
  const sentLine = [job.quoteNumber !== null ? formatQuoteNumber(job.quoteNumber) : 'Not sent yet', job.quotedAt ? `sent ${new Date(job.quotedAt).toLocaleDateString()}` : null].filter(Boolean).join(' · ');

  const deleteJob = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    remove(job.id);
    router.dismissAll();
    router.navigate('/history');
  };

  return (
    <Screen testID="job-screen">
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Text variant="title" style={styles.shrink}>{e.jobTitle}</Text>
          <StatusPill status={job.status} />
        </View>
        <Text variant="caption" tone="muted" testID="job-reference">{sentLine}</Text>
        {e.client && (
          <Text variant="body" tone="soft" testID="job-client">
            {[e.client.name, e.client.contact].filter(Boolean).join(' · ')}
            {e.client.address ? `\n${e.client.address}` : ''}
          </Text>
        )}
      </View>
      {!!e.scopeSummary && <Text variant="body" tone="soft" style={styles.block}>{e.scopeSummary}</Text>}

      {snapshot ? (
        <QuotedNumbers snapshot={snapshot} />
      ) : (
        <Card style={styles.block}>
          <Text variant="body">Share the quote to start tracking whether you won this job.</Text>
          <Button kind="secondary" label="Go to the quote" onPress={() => router.push(`/estimate/${id}/preview`)} style={{ marginTop: space.md }} testID="go-to-quote" />
        </Card>
      )}

      {snapshot && (
        <>
          <Text variant="eyebrow" tone="muted" style={styles.section}>Did you get the job?</Text>
          <View style={styles.decisions}>
            {DECISIONS.map((d) => (
              <OptionButton
                key={d.status}
                label={d.label}
                selected={job.status === d.status}
                onPress={() => {
                  if (canSetStatus(job.status, d.status)) setStatus(job.id, d.status);
                }}
                testID={`job-status-${d.status}`}
              />
            ))}
          </View>
          {decided && <Button kind="ghost" label="Still waiting to hear back" onPress={() => setStatus(job.id, 'quoted')} style={{ alignSelf: 'flex-start' }} testID="reopen-job" />}

          {job.status === 'rejected' && <RejectionForm job={job} onSave={(reason, note) => setRejection(job.id, reason, note)} />}
          {job.status === 'accepted' && <ActualsForm snapshot={snapshot} actuals={job.actuals} onSave={(actuals) => setActuals(job.id, actuals)} />}

          <Button kind="secondary" label={showQuote ? 'Hide the quote' : 'View the quote they got'} onPress={() => setShowQuote(!showQuote)} style={styles.block} testID="view-quote" />
          {showQuote && (
            <View style={styles.quote}>
              <QuoteView html={renderQuoteHtml(snapshot.estimate, { ...profile, business: snapshot.business }, new Date(snapshot.quotedAt), snapshot.quoteNumber)} />
            </View>
          )}
        </>
      )}

      {e.transcript.length > 0 && (
        <>
          <Button kind="ghost" label={showTranscript ? 'Hide what you said' : 'What you said'} onPress={() => setShowTranscript(!showTranscript)} style={styles.inlineButton} testID="toggle-transcript" />
          {showTranscript && (
            <Card>
              <Text variant="body" tone="soft" testID="job-transcript">
                {e.transcript.map((t) => (t.role === 'user' ? t.text : `Asked: ${t.text}`)).join('\n\n')}
              </Text>
            </Card>
          )}
        </>
      )}

      <View style={styles.actions}>
        <Button kind="secondary" label="Edit estimate" onPress={() => router.push(`/estimate/${id}`)} testID="edit-estimate" />
        <Button kind="danger" label={confirmDelete ? 'Tap again to delete' : 'Delete job'} onPress={deleteJob} testID="delete-job" />
      </View>
    </Screen>
  );
}

function QuotedNumbers({ snapshot }: { snapshot: QuoteSnapshot }) {
  const currency = snapshot.estimate.pricing.currency;
  return (
    <Card style={styles.block} testID="job-quote">
      <Text variant="eyebrow" tone="muted">Quoted</Text>
      <Text variant="display" numeric testID="job-quoted-total">{formatMoney(snapshot.totalCents, currency)}</Text>
      <View style={styles.facts}>
        <Fact label="Labour" value={formatHours(snapshot.labourHours)} />
        <Fact label="Your rate" value={`${formatMoney(snapshot.hourlyRateCents, currency)}/h`} />
        <Fact label="Margin" value={`${snapshot.marginPct}%`} />
        <Fact label="Materials" value={formatMoneyRange(snapshot.materialsCost, currency)} />
      </View>
    </Card>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text variant="caption" tone="muted">{label}</Text>
      <Text variant="label" numeric>{value}</Text>
    </View>
  );
}

function RejectionForm({ job, onSave }: { job: JobMeta; onSave: (reason: RejectionReason | null, note: string) => void }) {
  const [note, setNote] = useState(job.rejectionNote);
  return (
    <Card style={styles.block} testID="rejection-form">
      <Text variant="label" tone="soft">Why did you lose it? (optional)</Text>
      <View style={styles.chips}>
        {REJECTION_REASONS.map((r) => (
          <Chip key={r} label={REJECTION_LABEL[r]} selected={job.rejectionReason === r} onPress={() => onSave(job.rejectionReason === r ? null : r, note)} testID={`reason-${r}`} />
        ))}
      </View>
      <Input
        value={note}
        onChangeText={setNote}
        onBlur={() => {
          if (note !== job.rejectionNote) onSave(job.rejectionReason, note);
        }}
        placeholder="Anything worth remembering, e.g. their other quote was $900"
        testID="rejection-note"
      />
    </Card>
  );
}

function ActualsForm({ snapshot, actuals, onSave }: { snapshot: QuoteSnapshot; actuals: JobActuals | null; onSave: (actuals: JobActuals) => void }) {
  const currency = snapshot.estimate.pricing.currency;
  const [hours, setHours] = useState(actuals?.hours != null ? String(actuals.hours) : '');
  const [materials, setMaterials] = useState(actuals?.materialsCents != null ? (actuals.materialsCents / 100).toFixed(2) : '');
  const [date, setDate] = useState(actuals?.completedAt?.slice(0, 10) ?? today());
  const [note, setNote] = useState(actuals?.note ?? '');

  const hoursValue = hours.trim() === '' ? null : Number(hours);
  const materialsValue = materials.trim() === '' ? null : parseMoney(materials);
  const hoursValid = hoursValue === null || (Number.isFinite(hoursValue) && hoursValue > 0);
  const materialsValid = materials.trim() === '' || (materialsValue !== null && materialsValue >= 0);
  const dateValid = /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date));
  const canSave = hoursValid && materialsValid && dateValid && (hoursValue !== null || materialsValue !== null);

  const save = () =>
    onSave({
      hours: hoursValue,
      materialsCents: materialsValue,
      // Noon local time keeps the calendar date stable across time zones.
      completedAt: new Date(`${date}T12:00:00`).toISOString(),
      note: note.trim(),
    });

  return (
    <Card style={styles.block} testID="actuals-form">
      <Text variant="label" tone="soft">How did the job actually go?</Text>
      <Text variant="caption" tone="muted" style={styles.formIntro}>Logging real hours and spend shows where your quotes run tight.</Text>
      <View style={styles.formRow}>
        <View style={styles.formCell}>
          <Field label="Hours worked" hint={hoursValid ? undefined : 'Enter hours as a number, e.g. 6.5.'}>
            <Input value={hours} onChangeText={setHours} keyboardType="decimal-pad" placeholder={`${snapshot.labourHours.high}`} testID="actual-hours" />
          </Field>
        </View>
        <View style={styles.formCell}>
          <Field label={`Materials spent (${CURRENCY_SYMBOL[currency]})`} hint={materialsValid ? undefined : 'Enter an amount, e.g. 180.50.'}>
            <Input value={materials} onChangeText={setMaterials} keyboardType="decimal-pad" placeholder="0.00" testID="actual-materials" />
          </Field>
        </View>
      </View>
      <Field label="Finished on" hint={dateValid ? undefined : 'Use the format YYYY-MM-DD, e.g. 2026-09-14.'}>
        <Input value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" autoCapitalize="none" testID="actual-date" />
      </Field>
      <Field label="Note">
        <Input value={note} onChangeText={setNote} placeholder="e.g. rotten subfloor added a day" testID="actual-note" />
      </Field>
      <Button label={actuals ? 'Update actuals' : 'Save actuals'} onPress={save} disabled={!canSave} testID="save-actuals" />
      {actuals && <Comparison snapshot={snapshot} actuals={actuals} />}
    </Card>
  );
}

function Comparison({ snapshot, actuals }: { snapshot: QuoteSnapshot; actuals: JobActuals }) {
  const currency = snapshot.estimate.pricing.currency;
  const c = actualsComparison(snapshot, actuals);
  const lines: { label: string; value: string; tone: 'ink' | 'danger' | 'accent' }[] = [];
  if (actuals.hours !== null && c.hoursOver !== null) {
    lines.push({
      label: 'Hours',
      value: `${actuals.hours} h, quoted ${formatHours(snapshot.labourHours)}${c.hoursOver > 0 ? ` · ${quarterHours(c.hoursOver)} h over` : ''}`,
      tone: c.hoursOver > 0 ? 'danger' : 'ink',
    });
  }
  if (actuals.materialsCents !== null && c.materialsOverCents !== null) {
    lines.push({
      label: 'Materials',
      value: `${formatMoney(actuals.materialsCents, currency)}, quoted ${formatMoneyRange(snapshot.materialsCost, currency)}${c.materialsOverCents > 0 ? ` · ${formatMoney(c.materialsOverCents, currency)} over` : ''}`,
      tone: c.materialsOverCents > 0 ? 'danger' : 'ink',
    });
  }
  if (c.effectiveHourlyCents !== null) {
    lines.push({
      label: 'You earned',
      value: `${formatMoney(c.effectiveHourlyCents, currency)}/h against your ${formatMoney(snapshot.hourlyRateCents, currency)}/h rate`,
      tone: c.effectiveHourlyCents < snapshot.hourlyRateCents ? 'danger' : 'accent',
    });
  }
  return (
    <View style={styles.comparison} testID="actuals-comparison">
      {lines.map((l) => (
        <View key={l.label} style={styles.comparisonRow}>
          <Text variant="caption" tone="muted" style={styles.comparisonLabel}>{l.label}</Text>
          <Text variant="label" tone={l.tone} numeric style={styles.comparisonValue}>{l.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: space.xs },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
  block: { marginTop: space.lg },
  section: { marginTop: space.xl, marginBottom: space.sm },
  decisions: { gap: space.sm },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md, marginTop: space.md },
  fact: { flexBasis: '45%', flexGrow: 1, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginVertical: space.md },
  quote: { height: 520, marginTop: space.md, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: color.line },
  inlineButton: { alignSelf: 'flex-start', marginTop: space.lg },
  formIntro: { marginTop: 2, marginBottom: space.md },
  formRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  formCell: { flexGrow: 1, flexBasis: 140 },
  comparison: { marginTop: space.lg, paddingTop: space.md, gap: space.sm, borderTopWidth: 1, borderTopColor: color.line },
  comparisonRow: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  comparisonLabel: { width: 84 },
  comparisonValue: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.xl },
});
