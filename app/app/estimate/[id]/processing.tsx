import { useEffect } from 'react';
import { StyleSheet, View, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { selectEstimate, useEstimatesStore } from '@/store/estimatesStore';
import { color, space } from '@/theme/tokens';

/** Shows the transcript while the parse runs, then routes on the estimate's status. */
export default function Processing() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const e = useEstimatesStore(selectEstimate(id));

  useEffect(() => {
    if (!e) return;
    if (e.status === 'needs_answer') {
      const q = e.followUps.find((x) => x.status === 'asked');
      if (q) router.replace(`/estimate/${id}/question?q=${q.id}`);
    } else if (e.status === 'pricing') {
      router.replace(`/estimate/${id}/pricing`);
    } else if (e.status === 'ready') {
      router.replace(`/estimate/${id}`);
    } else if (e.status === 'unusable' || e.status === 'failed') {
      router.replace(`/estimate/${id}/unusable`);
    }
  }, [e, id, router]);

  const steps = ['Heard it', 'Working out the scope', 'Pricing materials'];
  return (
    <Screen scroll={false} style={{ paddingTop: insets.top + space.xl }} testID="processing-screen">
      <Text variant="eyebrow" tone="muted">You said</Text>
      <Card style={{ marginTop: space.sm }}>
        <Text variant="body">{e?.transcript.filter((t) => t.role === 'user').map((t) => t.text).join(' ') ?? ''}</Text>
      </Card>
      <View style={styles.steps}>
        {steps.map((s, i) => (
          <View key={s} style={styles.step}>
            {i === 0 ? <View style={styles.done} /> : i === 1 ? <ActivityIndicator size="small" color={color.accent} /> : <View style={styles.todo} />}
            <Text variant="body" tone={i === 2 ? 'muted' : 'ink'}>{s}</Text>
          </View>
        ))}
      </View>
      <View style={{ flex: 1 }} />
      <Button kind="ghost" label="Cancel" onPress={() => { router.dismissAll(); router.navigate('/'); }} testID="processing-cancel" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  steps: { marginTop: space.xxl, gap: space.lg },
  step: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 28 },
  done: { width: 20, height: 20, borderRadius: 10, backgroundColor: color.accent },
  todo: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: color.line },
});
