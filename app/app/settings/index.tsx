import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Link } from 'expo-router';
import { CURRENCY_SYMBOL, REGIONS, REGION_INFO, TRADES, TRADE_LABEL, parseMoney } from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Field, Input } from '@/components/Inputs';
import { OptionButton } from '@/components/OptionButton';
import { useProfileStore } from '@/store/profileStore';
import { space } from '@/theme/tokens';

export default function Settings() {
  const profile = useProfileStore((s) => s.profile);
  const { setTrade, setRegion, setRate, setMargin, setBusiness } = useProfileStore();
  const [rate, setRateText] = useState(String(profile.hourlyRate / 100));
  const [margin, setMarginText] = useState(String(profile.defaultMarginPct));
  const [biz, setBiz] = useState(profile.business);
  const [saved, setSaved] = useState(false);
  const sym = CURRENCY_SYMBOL[profile.currency];

  const save = () => {
    const r = parseMoney(rate);
    if (r && r > 0) setRate(r);
    const m = Number(margin);
    if (Number.isFinite(m) && m >= 0 && m < 100) setMargin(m);
    setBusiness(biz);
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <Screen testID="settings-screen">
      <Text variant="eyebrow" tone="muted">Pricing</Text>
      <Field label={`Hourly rate (${sym})`}><Input value={rate} onChangeText={setRateText} keyboardType="decimal-pad" testID="settings-rate" /></Field>
      <Field label="Default margin (%)"><Input value={margin} onChangeText={setMarginText} keyboardType="number-pad" testID="settings-margin" /></Field>

      <Text variant="eyebrow" tone="muted" style={styles.section}>Trade</Text>
      <View style={styles.list}>{TRADES.map((t) => <OptionButton key={t} label={TRADE_LABEL[t]} selected={profile.trade === t} onPress={() => setTrade(t)} />)}</View>

      <Text variant="eyebrow" tone="muted" style={styles.section}>Region</Text>
      <View style={styles.list}>{REGIONS.map((r) => <OptionButton key={r} label={`${REGION_INFO[r].label} · ${REGION_INFO[r].currency}`} selected={profile.region === r} onPress={() => setRegion(r)} />)}</View>

      <Text variant="eyebrow" tone="muted" style={styles.section}>Business details</Text>
      <Field label="Name"><Input value={biz.name} onChangeText={(name) => setBiz({ ...biz, name })} testID="settings-business-name" /></Field>
      <Field label="Phone"><Input value={biz.phone} onChangeText={(phone) => setBiz({ ...biz, phone })} keyboardType="phone-pad" /></Field>
      <Field label="Email"><Input value={biz.email} onChangeText={(email) => setBiz({ ...biz, email })} autoCapitalize="none" /></Field>
      <Field label="Address"><Input value={biz.address} onChangeText={(address) => setBiz({ ...biz, address })} multiline /></Field>
      <Field label="Footer note on quotes"><Input value={biz.footerNote} onChangeText={(footerNote) => setBiz({ ...biz, footerNote })} multiline placeholder="Prices include materials and labour as described…" /></Field>
      <Button label={saved ? 'Saved' : 'Save'} size="lg" onPress={save} testID="settings-save" />

      <Text variant="eyebrow" tone="muted" style={styles.section}>Learning</Text>
      <Link href="/settings/materials" asChild><Button kind="secondary" label="Prices" testID="settings-materials" /></Link>
      <View style={{ height: space.sm }} />
      <Link href="/settings/about" asChild><Button kind="ghost" label="About & server" testID="settings-about" /></Link>
    </Screen>
  );
}

const styles = StyleSheet.create({ section: { marginTop: space.xl, marginBottom: space.sm }, list: { gap: space.sm } });
