import { useEffect, useState } from 'react';
import { Screen } from '@/components/Screen';
import { Text } from '@/components/Text';
import { Card } from '@/components/Card';
import { api, apiBaseUrl, type ServerHealth } from '@/api/client';
import { space } from '@/theme/tokens';

function modeLabel(health: ServerHealth): string {
  if (health.mode === 'mock') return 'Connected · demo mode (fixture estimates, no live prices)';
  if (health.mode === 'ollama') return `Connected · local Ollama${health.model ? ` (${health.model})` : ''}`;
  return 'Connected · live';
}

export default function About() {
  const [health, setHealth] = useState<ServerHealth | null | 'loading'>('loading');
  useEffect(() => {
    api.health().then(setHealth);
  }, []);
  return (
    <Screen testID="about-screen">
      <Card>
        <Text variant="eyebrow" tone="muted">Estimate server</Text>
        <Text variant="body" style={{ marginTop: space.xs }}>{apiBaseUrl()}</Text>
        <Text variant="caption" tone={health && health !== 'loading' ? (health.mode === 'mock' ? 'assumed' : 'accent') : 'danger'} style={{ marginTop: space.sm }} testID="server-mode">
          {health === 'loading' ? 'Checking…' : health ? modeLabel(health) : 'Not reachable'}
        </Text>
      </Card>
      <Text variant="caption" tone="muted" style={{ marginTop: space.xl }}>
        Set EXPO_PUBLIC_API_URL to point the app at your server. Your voice is transcribed on this device; only the text is sent.
      </Text>
    </Screen>
  );
}
