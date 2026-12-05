import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { OptionButton } from '@/components/OptionButton';
import { Input } from '@/components/Inputs';
import { RecordButton } from '@/components/RecordButton';
import { useSpeech } from '@/speech/useSpeech';
import { selectEstimate, useEstimatesStore } from '@/store/estimatesStore';
import { useProfileStore } from '@/store/profileStore';
import { answerQuestion } from '@/pipeline/answerQuestion';
import { space } from '@/theme/tokens';

export default function Question() {
  const { id, q } = useLocalSearchParams<{ id: string; q: string }>();
  const router = useRouter();
  const e = useEstimatesStore(selectEstimate(id));
  const profile = useProfileStore((s) => s.profile);
  const speech = useSpeech();
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState('');
  const question = e?.followUps.find((x) => x.id === q);

  const go = async (answer: string | null) => {
    if (!e || !question || busy) return;
    setBusy(true);
    const step = await answerQuestion(e.id, question.id, answer, profile);
    setBusy(false);
    if (step.kind === 'question') router.replace(`/estimate/${id}/question?q=${step.questionId}`);
    else if (step.kind === 'unusable' || step.kind === 'failed') router.replace(`/estimate/${id}/unusable`);
    else router.replace(`/estimate/${id}`);
  };

  useEffect(() => {
    if (!speech.listening && speech.final) {
      const text = speech.final;
      speech.reset();
      void go(text);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.listening, speech.final]);

  if (!e || !question) return null;
  return (
    <Screen testID="question-screen">
      <Text variant="eyebrow" tone="muted">Question {e.questionsAsked + 1} of at most 2</Text>
      <Text variant="title" style={{ marginTop: space.sm }} testID="question-text">{question.question}</Text>
      <Text variant="body" tone="muted" style={{ marginTop: space.sm, marginBottom: space.xl }}>{question.why}</Text>
      <View style={{ gap: space.sm }}>
        {question.options.map((o, i) => (
          <OptionButton key={o.value} label={o.label} onPress={() => go(o.value)} testID={`option-${i}`} />
        ))}
      </View>
      <View style={styles.or}>
        <Text variant="caption" tone="muted">or say it</Text>
      </View>
      {speech.supported ? (
        <RecordButton listening={speech.listening} onPress={() => (speech.listening ? speech.stop() : void speech.start())} disabled={busy} />
      ) : (
        <View style={{ gap: space.sm }}>
          <Input value={typed} onChangeText={setTyped} placeholder="Type an answer" testID="answer-input" />
          <Button label="Answer" kind="secondary" disabled={!typed.trim()} onPress={() => go(typed.trim())} testID="answer-submit" />
        </View>
      )}
      <View style={{ marginTop: space.xl }}>
        <Button kind="ghost" label="Skip – just assume" loading={busy} onPress={() => go(null)} testID="question-skip" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ or: { alignItems: 'center', marginVertical: space.lg } });
