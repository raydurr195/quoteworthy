import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatQuoteNumber, type JobStatus } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Chip } from '@/components/Chip';
import { StatusPill } from '@/components/Badges';
import { daysWaiting, jobHref, jobTotalLabel } from '@/jobs/display';
import { useEstimatesStore } from '@/store/estimatesStore';
import { space } from '@/theme/tokens';

type Filter = 'all' | JobStatus;

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'draft', label: 'Drafts' },
  { key: 'quoted', label: 'Quoted' },
  { key: 'accepted', label: 'Won' },
  { key: 'rejected', label: 'Lost' },
  { key: 'no_response', label: 'No reply' },
];

const EMPTY: Record<Filter, string> = {
  all: 'No jobs yet. Record one from the home screen.',
  draft: 'No drafts. Estimates you haven’t sent a quote for show up here.',
  quoted: 'No quotes waiting on a decision.',
  accepted: 'No won jobs yet.',
  rejected: 'No lost jobs.',
  no_response: 'No quotes marked as no reply.',
};

export default function Jobs() {
  const router = useRouter();
  const order = useEstimatesStore((s) => s.order);
  const byId = useEstimatesStore((s) => s.byId);
  const jobs = useEstimatesStore((s) => s.jobs);
  const remove = useEstimatesStore((s) => s.remove);
  const [filter, setFilter] = useState<Filter>('all');

  const items = useMemo(() => order.filter((id) => byId[id]).map((id) => ({ e: byId[id], job: jobs[id], status: jobs[id]?.status ?? ('draft' as JobStatus) })), [order, byId, jobs]);
  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: items.length, draft: 0, quoted: 0, accepted: 0, rejected: 0, no_response: 0 };
    for (const item of items) c[item.status]++;
    return c;
  }, [items]);
  const visible = filter === 'all' ? items : items.filter((item) => item.status === filter);
  const now = new Date();

  return (
    <Screen testID="history-screen">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar} contentContainerStyle={styles.filters}>
        {FILTERS.map((f) => (
          <Chip key={f.key} label={counts[f.key] > 0 ? `${f.label} ${counts[f.key]}` : f.label} selected={filter === f.key} onPress={() => setFilter(f.key)} testID={`filter-${f.key}`} />
        ))}
      </ScrollView>

      {visible.length === 0 && <Text variant="body" tone="muted">{EMPTY[filter]}</Text>}

      {visible.map(({ e, job, status }) => {
        const dead = e.status === 'unusable' || e.status === 'failed';
        const waiting = daysWaiting(job, now);
        const details = [
          job && job.quoteNumber !== null ? formatQuoteNumber(job.quoteNumber) : null,
          e.client?.name || null,
          new Date(job?.quotedAt ?? e.createdAt).toLocaleDateString(),
        ].filter(Boolean).join(' · ');
        return (
          <Pressable key={e.id} onPress={() => router.push(jobHref(e, job))} testID={`history-${e.id}`}>
            <Card style={styles.card}>
              <View style={styles.main}>
                <View style={styles.titleRow}>
                  <Text variant="label" numberOfLines={1} style={styles.title}>{e.jobTitle || 'Untitled job'}</Text>
                  {!dead && <StatusPill status={status} />}
                </View>
                <Text variant="caption" tone="muted" numberOfLines={1}>{details}</Text>
                {waiting !== null && <Text variant="caption" tone="assumed">No decision after {waiting} days. Mark it as no reply?</Text>}
              </View>
              <View style={styles.side}>
                <Text variant="label" numeric>{jobTotalLabel(e, job)}</Text>
                {status === 'draft' && <Button kind="ghost" label="Delete" onPress={() => remove(e.id)} testID={`delete-${e.id}`} />}
              </View>
            </Card>
          </Pressable>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  filterBar: { flexGrow: 0, marginHorizontal: -space.lg, marginBottom: space.md },
  filters: { gap: space.sm, paddingHorizontal: space.lg },
  card: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.sm, paddingVertical: space.md },
  main: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  title: { flexShrink: 1 },
  side: { alignItems: 'flex-end' },
});
