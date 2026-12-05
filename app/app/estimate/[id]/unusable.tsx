import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { selectEstimate, useEstimatesStore } from '@/store/estimatesStore';
import { space } from '@/theme/tokens';

export default function Unusable() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const e = useEstimatesStore(selectEstimate(id));
  const remove = useEstimatesStore((s) => s.remove);
  const failed = e?.status === 'failed';
  return (
    <Screen testID="unusable-screen">
      <Text variant="title">{failed ? 'That didn’t go through' : 'I couldn’t make an estimate from that'}</Text>
      <Text variant="body" tone="soft" style={{ marginTop: space.md }} testID="unusable-reason">{e?.unusableReason ?? 'The recording didn’t contain a job I could price.'}</Text>
      {e && e.transcript.length > 0 && (
        <Card style={{ marginTop: space.xl }}>
          <Text variant="eyebrow" tone="muted">What I heard</Text>
          <Text variant="body" tone="muted" style={{ marginTop: space.xs }}>{e.transcript.filter((t) => t.role === 'user').map((t) => t.text).join(' ')}</Text>
        </Card>
      )}
      <View style={{ gap: space.sm, marginTop: space.xxl }}>
        <Button label="Record again" size="lg" onPress={() => { if (e) remove(e.id); router.dismissAll(); router.navigate('/'); }} testID="record-again" />
      </View>
    </Screen>
  );
}
