import { useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  CURRENCY_SYMBOL, UNITS, UNIT_LABEL, formatMoney, newId, observationFrom, parseMoney, priced, type CollapseStrategy, type Estimate, type LabourLine, type MaterialLine, type Provenance, type Range, type ScopeItem, type Unit,
} from '@estimate/shared';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Button } from '@/components/Button';
import { Field, Input, QuickChips, RangeStepper } from '@/components/Inputs';
import { OptionButton } from '@/components/OptionButton';
import { ProvenanceBadge, ConfidenceDot } from '@/components/Badges';
import { selectEstimate, useEstimatesStore } from '@/store/estimatesStore';
import { useProfileStore } from '@/store/profileStore';
import { useLearningStore } from '@/store/learningStore';
import { usePricesStore } from '@/store/pricesStore';
import { lookupMaterial } from '@/pipeline/pricing';
import { color, space } from '@/theme/tokens';

type Kind = 'labour' | 'material' | 'scope' | 'hourlyRate' | 'marginPct' | 'summary';

const corrected = (previous: Provenance | null): Provenance => ({ kind: 'corrected', at: new Date().toISOString(), previous });

export default function Edit() {
  const { id, kind, line, field } = useLocalSearchParams<{ id: string; kind: Kind; line?: string; field?: string }>();
  const router = useRouter();
  const e = useEstimatesStore(selectEstimate(id));
  const update = useEstimatesStore((s) => s.update);
  if (!e) return null;
  const done = () => router.back();
  const apply = (f: (x: Estimate) => Estimate) => {
    update(e.id, f);
    done();
  };
  switch (kind) {
    case 'labour':
      return <LabourEdit e={e} line={e.labour.find((l) => l.id === line) ?? null} apply={apply} />;
    case 'material':
      return <MaterialEdit e={e} line={e.materials.find((m) => m.id === line) ?? null} focus={field} apply={apply} />;
    case 'scope':
      return <ScopeEdit e={e} item={e.scope.find((s) => s.id === line) ?? null} apply={apply} />;
    case 'hourlyRate':
      return <RateEdit e={e} apply={apply} />;
    case 'marginPct':
      return <MarginEdit e={e} apply={apply} />;
    case 'summary':
      return <SummaryEdit e={e} apply={apply} />;
    default:
      return null;
  }
}

type Apply = (f: (x: Estimate) => Estimate) => void;

function Rationale({ p }: { p: Provenance }) {
  if (p.kind === 'assumed' || p.kind === 'preference') {
    return (
      <View style={styles.rationale}>
        <ProvenanceBadge provenance={p} />
        <Text variant="caption" tone="soft" style={{ flex: 1 }}>{p.rationale}</Text>
      </View>
    );
  }
  if (p.kind === 'stated' && p.quote) {
    return <Text variant="caption" tone="muted" style={{ marginBottom: space.md }}>You said: “{p.quote}”</Text>;
  }
  return null;
}

function LabourEdit({ e, line, apply }: { e: Estimate; line: LabourLine | null; apply: Apply }) {
  const [desc, setDesc] = useState(line?.description ?? '');
  const [hours, setHours] = useState<Range>(line?.hours.value ?? { low: 2, high: 2 });
  const save = () =>
    apply((x) => {
      const hoursField = { value: hours, provenance: corrected(line?.hours.provenance ?? null) };
      if (line) return { ...x, labour: x.labour.map((l) => (l.id === line.id ? { ...l, description: desc || l.description, hours: hoursField } : l)) };
      return { ...x, labour: [...x.labour, { id: newId('lab'), description: desc || 'Labour', hours: hoursField }] };
    });
  const remove = () => apply((x) => ({ ...x, labour: x.labour.filter((l) => l.id !== line?.id) }));
  return (
    <Screen testID="edit-labour">
      {line && <Rationale p={line.hours.provenance} />}
      <Field label="What"><Input value={desc} onChangeText={setDesc} placeholder="e.g. Fit vanity" testID="labour-desc" /></Field>
      <Field label="Hours">
        <RangeStepper value={hours} onChange={setHours} step={0.5} format={(n) => `${n}`} testID="hours" />
        <QuickChips values={[0.5, 1, 2, 4, 8]} format={(v) => `${v} h`} onPick={(v) => setHours({ low: v, high: v })} />
      </Field>
      <Button label="Save" size="lg" onPress={save} testID="edit-save" />
      {line && <Button kind="danger" label="Remove line" onPress={remove} style={{ marginTop: space.sm }} testID="edit-remove" />}
    </Screen>
  );
}

function MaterialEdit({ e, line, focus, apply }: { e: Estimate; line: MaterialLine | null; focus?: string; apply: Apply }) {
  const profile = useProfileStore((s) => s.profile);
  const record = usePricesStore((s) => s.record);
  const prefer = useLearningStore((s) => s.prefer);
  const sym = CURRENCY_SYMBOL[e.pricing.currency];
  const [name, setName] = useState(line?.name ?? '');
  const [brand, setBrand] = useState(line?.brand.value ?? '');
  const [supplier, setSupplier] = useState(line?.supplier.value ?? '');
  const [qty, setQty] = useState<Range>(line?.quantity.value ?? { low: 1, high: 1 });
  const [unit, setUnit] = useState<Unit>(line?.unit ?? 'each');
  const current = line?.unitPrice?.value ?? line?.priceHint ?? null;
  const [priceText, setPriceText] = useState(current && current.low === current.high ? (current.low / 100).toFixed(2) : '');
  const [rememberIt, setRememberIt] = useState(true);
  const [collapse, setCollapse] = useState<CollapseStrategy | null>(line?.collapse ?? null);
  const priceMinor = parseMoney(priceText);
  const priceChanged = priceMinor !== null && (!current || current.low !== priceMinor || current.high !== priceMinor);

  const save = () =>
    apply((x) => {
      const now = new Date().toISOString();
      const base: MaterialLine = line ?? {
        id: newId('mat'), name: name || 'Material', normalizedName: name.toLowerCase(), spec: null,
        brand: { value: null, provenance: { kind: 'stated', quote: null } }, supplier: { value: null, provenance: { kind: 'stated', quote: null } },
        quantity: { value: qty, provenance: { kind: 'stated', quote: null } }, unit, unitPrice: null, priceHint: null, priceHintRationale: null, pricingStatus: 'resolved', collapse: null,
      };
      const next: MaterialLine = {
        ...base,
        name: name || base.name,
        unit,
        brand: (brand || null) !== base.brand.value ? { value: brand || null, provenance: corrected(base.brand.provenance) } : base.brand,
        supplier: (supplier || null) !== base.supplier.value ? { value: supplier || null, provenance: corrected(base.supplier.provenance) } : base.supplier,
        quantity: qty.low !== base.quantity.value.low || qty.high !== base.quantity.value.high ? { value: qty, provenance: corrected(base.quantity.provenance) } : base.quantity,
        collapse,
        unitPrice: priceChanged && priceMinor !== null ? priced({ low: priceMinor, high: priceMinor }, { kind: 'user', at: now }) : base.unitPrice ?? (base.priceHint ? priced(base.priceHint, { kind: 'estimated', rationale: base.priceHintRationale ?? 'Rough estimate' }) : null),
        pricingStatus: 'resolved',
      };
      if (priceChanged && priceMinor !== null && rememberIt) {
        record(observationFrom({ material: next, region: profile.region, currency: profile.currency, unitPrice: { low: priceMinor, high: priceMinor }, source: 'corrected', jobId: x.id }));
      }
      if (brand !== (base.brand.value ?? '') || supplier !== (base.supplier.value ?? '') || next.quantity !== base.quantity) {
        prefer({ material: next, jobType: x.jobType, brand: brand || null, supplier: supplier || null, quantity: qty });
      }
      return { ...x, materials: line ? x.materials.map((m) => (m.id === line.id ? next : m)) : [...x.materials, next] };
    });
  const remove = () => apply((x) => ({ ...x, materials: x.materials.filter((m) => m.id !== line?.id) }));
  const lookup = () => {
    if (line) void lookupMaterial(e.id, line.id, profile.region);
    apply((x) => x);
  };

  return (
    <Screen testID="edit-material">
      {line && focus === 'quantity' && <Rationale p={line.quantity.provenance} />}
      {line && focus === 'brand' && <Rationale p={line.brand.provenance} />}
      <Field label="Material"><Input value={name} onChangeText={setName} placeholder="e.g. Basin mixer tap" testID="material-name" /></Field>
      <Field label="Quantity">
        <RangeStepper value={qty} onChange={setQty} step={1} testID="qty" />
        <View style={styles.units}>
          {(['each', 'm', 'm2', 'pack', 'box', 'litre', 'set'] as Unit[]).concat(UNITS.includes(unit) && !['each', 'm', 'm2', 'pack', 'box', 'litre', 'set'].includes(unit) ? [unit] : []).map((u) => (
            <OptionButton key={u} label={UNIT_LABEL[u] || 'each'} selected={unit === u} onPress={() => setUnit(u)} />
          ))}
        </View>
      </Field>
      <Field label={`Price per ${UNIT_LABEL[unit] || 'item'} (${sym})`} hint={line?.unitPrice?.source.kind === 'lookup' ? `Looked up: ${line.unitPrice.source.sources.map((s) => s.retailer ?? s.title).filter(Boolean).join(', ')}` : line?.unitPrice?.source.kind === 'estimated' ? `Estimated: ${line.unitPrice.source.rationale}` : undefined}>
        {line?.unitPrice && (
          <View style={styles.priceMeta}>
            <ConfidenceDot confidence={line.unitPrice.confidence} />
            <Text variant="caption" tone="muted">currently {current ? (current.low === current.high ? formatMoney(current.low, e.pricing.currency, { minor: true }) : `${formatMoney(current.low, e.pricing.currency, { minor: true })}–${formatMoney(current.high, e.pricing.currency, { minor: true })}`) : '—'}</Text>
          </View>
        )}
        <Input value={priceText} onChangeText={setPriceText} keyboardType="decimal-pad" placeholder="Enter the price you'd pay" testID="material-price" />
        <View style={styles.switchRow}>
          <Text variant="label" tone="soft">Remember this price</Text>
          <Switch value={rememberIt} onValueChange={setRememberIt} trackColor={{ true: color.accent, false: color.line }} thumbColor="#fff" testID="remember-price" />
        </View>
        {line && <Button kind="ghost" label="Look it up again" onPress={lookup} style={{ alignSelf: 'flex-start' }} testID="lookup-again" />}
      </Field>
      <Field label="Brand"><Input value={brand} onChangeText={setBrand} placeholder="Any" testID="material-brand" /></Field>
      <Field label="Supplier"><Input value={supplier} onChangeText={setSupplier} placeholder="Where you'd buy it" testID="material-supplier" /></Field>
      {e.pricing.collapseMode === 'single' && (
        <Field label="When shown as one number, use">
          <View style={styles.units}>
            {([null, 'low', 'midpoint', 'high'] as (CollapseStrategy | null)[]).map((c) => (
              <OptionButton key={String(c)} label={c === null ? 'Default' : c === 'midpoint' ? 'Middle' : c === 'low' ? 'Low end' : 'High end'} selected={collapse === c} onPress={() => setCollapse(c)} />
            ))}
          </View>
        </Field>
      )}
      <Button label="Save" size="lg" onPress={save} testID="edit-save" />
      {line && <Button kind="danger" label="Remove line" onPress={remove} style={{ marginTop: space.sm }} testID="edit-remove" />}
    </Screen>
  );
}

function ScopeEdit({ e, item, apply }: { e: Estimate; item: ScopeItem | null; apply: Apply }) {
  const [text, setText] = useState(item?.description.value ?? '');
  const [include, setInclude] = useState(item?.includeInQuote ?? true);
  const save = () =>
    apply((x) => {
      if (item) return { ...x, scope: x.scope.map((s) => (s.id === item.id ? { ...s, description: text !== s.description.value ? { value: text, provenance: corrected(s.description.provenance) } : s.description, includeInQuote: include } : s)) };
      return { ...x, scope: [...x.scope, { id: newId('scope'), description: { value: text, provenance: corrected(null) }, includeInQuote: include }] };
    });
  const remove = () => apply((x) => ({ ...x, scope: x.scope.filter((s) => s.id !== item?.id) }));
  return (
    <Screen testID="edit-scope">
      {item && <Rationale p={item.description.provenance} />}
      <Field label="Scope item"><Input value={text} onChangeText={setText} multiline testID="scope-text" /></Field>
      <View style={styles.switchRow}>
        <Text variant="label" tone="soft">Show on the customer quote</Text>
        <Switch value={include} onValueChange={setInclude} trackColor={{ true: color.accent, false: color.line }} thumbColor="#fff" />
      </View>
      <Button label="Save" size="lg" onPress={save} testID="edit-save" style={{ marginTop: space.lg }} />
      {item && <Button kind="danger" label="Remove" onPress={remove} style={{ marginTop: space.sm }} testID="edit-remove" />}
    </Screen>
  );
}

function RateEdit({ e, apply }: { e: Estimate; apply: Apply }) {
  const sym = CURRENCY_SYMBOL[e.pricing.currency];
  const [text, setText] = useState((e.pricing.hourlyRate.value / 100).toString());
  const setProfileRate = useProfileStore((s) => s.setRate);
  const [alsoDefault, setAlsoDefault] = useState(false);
  const minor = parseMoney(text);
  return (
    <Screen testID="edit-rate">
      <Rationale p={e.pricing.hourlyRate.provenance} />
      <Field label={`Hourly rate for this job (${sym})`}><Input value={text} onChangeText={setText} keyboardType="decimal-pad" autoFocus testID="rate-input" /></Field>
      <View style={styles.switchRow}>
        <Text variant="label" tone="soft">Make this my default rate</Text>
        <Switch value={alsoDefault} onValueChange={setAlsoDefault} trackColor={{ true: color.accent, false: color.line }} thumbColor="#fff" />
      </View>
      <Button
        label="Save"
        size="lg"
        disabled={!minor || minor <= 0}
        style={{ marginTop: space.lg }}
        testID="edit-save"
        onPress={() => {
          if (alsoDefault && minor) setProfileRate(minor);
          apply((x) => ({ ...x, pricing: { ...x.pricing, hourlyRate: { value: minor!, provenance: corrected(x.pricing.hourlyRate.provenance) } } }));
        }}
      />
    </Screen>
  );
}

function MarginEdit({ e, apply }: { e: Estimate; apply: Apply }) {
  const [text, setText] = useState(String(e.pricing.marginPct.value));
  const pct = Number(text);
  const valid = Number.isFinite(pct) && pct >= 0 && pct < 100;
  return (
    <Screen testID="edit-margin">
      <Field label="Margin on this job (%)" hint="Folded into the customer’s line prices. Never shown as a separate line.">
        <Input value={text} onChangeText={setText} keyboardType="number-pad" autoFocus testID="margin-input" />
        <QuickChips values={[0, 10, 15, 20, 25, 30]} format={(v) => `${v}%`} onPick={(v) => setText(String(v))} />
      </Field>
      <Button label="Save" size="lg" disabled={!valid} testID="edit-save" onPress={() => apply((x) => ({ ...x, pricing: { ...x.pricing, marginPct: { value: pct, provenance: corrected(x.pricing.marginPct.provenance) } } }))} />
    </Screen>
  );
}

function SummaryEdit({ e, apply }: { e: Estimate; apply: Apply }) {
  const [text, setText] = useState(e.scopeSummary);
  const [title, setTitle] = useState(e.jobTitle);
  return (
    <Screen testID="edit-summary">
      <Field label="Job title"><Input value={title} onChangeText={setTitle} testID="title-input" /></Field>
      <Field label="Summary shown to the customer"><Input value={text} onChangeText={setText} multiline testID="summary-input" /></Field>
      <Button label="Save" size="lg" testID="edit-save" onPress={() => apply((x) => ({ ...x, jobTitle: title || x.jobTitle, scopeSummary: text }))} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  rationale: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginBottom: space.lg, padding: space.md, backgroundColor: color.assumedTint, borderRadius: 12 },
  units: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  priceMeta: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
});
