import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Field, Input } from '@/components/Inputs';
import { useProfileStore } from '@/store/profileStore';
import { space } from '@/theme/tokens';

export default function BusinessStep() {
  const router = useRouter();
  const business = useProfileStore((s) => s.profile.business);
  const setBusiness = useProfileStore((s) => s.setBusiness);
  const complete = useProfileStore((s) => s.completeOnboarding);
  const [form, setForm] = useState(business);
  const finish = () => {
    setBusiness(form);
    complete();
    router.replace('/');
  };
  return (
    <Screen testID="onboarding-business">
      <Text variant="eyebrow" tone="muted">Step 4 of 4</Text>
      <Text variant="title" style={styles.h}>Your details for quotes</Text>
      <Text variant="body" tone="muted" style={styles.p}>These go at the top of every customer PDF. You can skip for now.</Text>
      <Field label="Business or your name"><Input value={form.name} onChangeText={(name) => setForm({ ...form, name })} placeholder="e.g. Dave Plumbing" testID="business-name" /></Field>
      <Field label="Phone"><Input value={form.phone} onChangeText={(phone) => setForm({ ...form, phone })} keyboardType="phone-pad" testID="business-phone" /></Field>
      <Field label="Email"><Input value={form.email} onChangeText={(email) => setForm({ ...form, email })} keyboardType="email-address" autoCapitalize="none" testID="business-email" /></Field>
      <Field label="Address"><Input value={form.address} onChangeText={(address) => setForm({ ...form, address })} multiline testID="business-address" /></Field>
      <View style={{ gap: space.sm, marginTop: space.lg }}>
        <Button label="Finish" size="lg" onPress={finish} testID="business-finish" />
        <Button label="Skip for now" kind="ghost" onPress={() => { complete(); router.replace('/'); }} testID="business-skip" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({ h: { marginTop: space.sm }, p: { marginTop: space.sm, marginBottom: space.xl } });
