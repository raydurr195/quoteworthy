import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Link, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { TranscriptTurn } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { RecordButton } from '@/components/RecordButton';
import { Input } from '@/components/Inputs';
import { Card } from '@/components/Card';
import { useSpeech } from '@/speech/useSpeech';
import { useProfileStore } from '@/store/profileStore';
import { useEstimatesStore } from '@/store/estimatesStore';
import { runEstimate } from '@/pipeline/runEstimate';
import { StatusPill } from '@/components/Badges';
import { jobHref, jobTotalLabel } from '@/jobs/display';
import { color, radius, space } from '@/theme/tokens';

export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const profile = useProfileStore((s) => s.profile);
  const order = useEstimatesStore((s) => s.order);
  const byId = useEstimatesStore((s) => s.byId);
  const jobs = useEstimatesStore((s) => s.jobs);
  const recent = useMemo(() => order.slice(0, 3).map((id) => byId[id]).filter(Boolean), [order, byId]);
  const speech = useSpeech(profile.region === 'US' || profile.region === 'CA' ? 'en-US' : profile.region === 'AU' ? 'en-AU' : 'en-GB');
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);

  // When recording stops with a transcript, show it for a quick check before estimating.
  const transcript = [speech.final, speech.interim].filter(Boolean).join(' ');
  useEffect(() => {
    if (!speech.listening && speech.final) {
      setDraft(speech.final);
      setTyping(true);
      speech.reset();
    }
  }, [speech.listening, speech.final, speech]);

  const submit = async (text: string, via: 'voice' | 'typed') => {
    const clean = text.trim();
    if (!clean || busy) return;
    setBusy(true);
    const turns: TranscriptTurn[] = [{ role: 'user', text: clean, at: new Date().toISOString(), via }];
    const step = await runEstimate(turns, profile);
    setBusy(false);
    setDraft('');
    setTyping(false);
    router.push(`/estimate/${step.estimateId}/processing`);
  };

  return (
    <Screen scroll={false} padded={false} testID="home-screen">
      <View style={[styles.top, { paddingTop: insets.top + space.lg }]}>
        <View style={styles.topRow}>
          <View>
            <Text variant="eyebrow" tone="muted">Quoteworthy</Text>
            <Text variant="title">{profile.business.name || 'New estimate'}</Text>
          </View>
          <Link href="/settings" asChild>
            <Pressable style={styles.iconBtn} testID="settings-link" accessibilityLabel="Settings">
              <Text variant="label" tone="accent">Settings</Text>
            </Pressable>
          </Link>
        </View>

        {recent.length > 0 && !typing && (
          <View style={{ marginTop: space.xl }}>
            <View style={styles.topRow}>
              <Text variant="eyebrow" tone="muted">Recent</Text>
              <Link href="/history" asChild>
                <Pressable testID="history-link" style={{ minHeight: 32, justifyContent: 'center' }}>
                  <Text variant="caption" tone="accent">See all</Text>
                </Pressable>
              </Link>
            </View>
            {recent.map((e) => {
              const job = jobs[e.id];
              return (
                <Pressable key={e.id} onPress={() => router.push(jobHref(e, job))} testID={`recent-${e.id}`}>
                  <Card style={styles.recentCard}>
                    <Text variant="label" style={{ flex: 1 }} numberOfLines={1}>{e.jobTitle}</Text>
                    {job && job.status !== 'draft' ? <StatusPill status={job.status} /> : null}
                    <Text variant="label" numeric tone="soft">{jobTotalLabel(e, job)}</Text>
                  </Card>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.xl }]}>
        {typing ? (
          <View style={{ gap: space.md }} testID="type-sheet">
            <Text variant="heading">{speech.supported ? 'Check it, then estimate' : 'Describe the job'}</Text>
            <Input
              multiline
              autoFocus
              value={draft}
              onChangeText={setDraft}
              placeholder="e.g. replacing a bathroom vanity, maybe six hours, need the vanity unit, taps, new supply lines"
              testID="job-input"
            />
            <Button label="Estimate this" size="lg" loading={busy} onPress={() => submit(draft, speech.final ? 'voice' : 'typed')} testID="estimate-submit" disabled={!draft.trim()} />
            <Button label="Cancel" kind="ghost" onPress={() => { setTyping(false); setDraft(''); }} testID="type-cancel" />
          </View>
        ) : (
          <>
            {speech.listening && (
              <View style={styles.transcript} testID="live-transcript">
                <Text variant="body" tone={transcript ? 'ink' : 'muted'}>{transcript || 'Listening…'}</Text>
              </View>
            )}
            {speech.error && <Text variant="caption" tone="danger" style={{ textAlign: 'center' }}>{speech.error}</Text>}
            {speech.supported ? (
              <RecordButton listening={speech.listening} onPress={() => (speech.listening ? speech.stop() : void speech.start())} disabled={busy} />
            ) : (
              <Text variant="caption" tone="muted" style={{ textAlign: 'center' }}>Voice isn’t available here, so type the job instead.</Text>
            )}
            <Button label={speech.supported ? 'Type it instead' : 'Describe a job'} kind={speech.supported ? 'secondary' : 'primary'} size="lg" onPress={() => setTyping(true)} testID="type-it-instead" />
          </>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flex: 1, paddingHorizontal: space.lg },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  iconBtn: { minHeight: 44, justifyContent: 'center', paddingHorizontal: space.sm },
  recentCard: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, marginTop: space.sm },
  bottom: { paddingHorizontal: space.lg, gap: space.lg },
  transcript: { backgroundColor: color.surface, borderRadius: radius.md, padding: space.lg, minHeight: 72, borderWidth: 1, borderColor: color.line },
});
