import { Platform } from 'react-native';
import { api, apiBaseUrl, ApiError } from '@/api/client';
import { friendlyError } from '@/pipeline/runEstimate';

describe('api client auth', () => {
  const originalToken = process.env.EXPO_PUBLIC_API_TOKEN;

  afterEach(() => {
    if (originalToken === undefined) delete process.env.EXPO_PUBLIC_API_TOKEN;
    else process.env.EXPO_PUBLIC_API_TOKEN = originalToken;
    jest.restoreAllMocks();
  });

  const stubFetch = () => {
    const fetchMock = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, mode: 'mock', model: null }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    return fetchMock;
  };

  const headersOf = (fetchMock: jest.Mock): Record<string, string> =>
    ((fetchMock.mock.calls[0][1] ?? {}).headers ?? {}) as Record<string, string>;

  it('sends no Authorization header when no token is configured', async () => {
    delete process.env.EXPO_PUBLIC_API_TOKEN;
    const fetchMock = stubFetch();
    await api.health();
    expect(headersOf(fetchMock)).not.toHaveProperty('authorization');
  });

  it('sends a bearer token when one is configured', async () => {
    process.env.EXPO_PUBLIC_API_TOKEN = 'shared-secret';
    const fetchMock = stubFetch();
    await api.health();
    expect(headersOf(fetchMock).authorization).toBe('Bearer shared-secret');
  });

  it('sends the token on posts as well as health', async () => {
    process.env.EXPO_PUBLIC_API_TOKEN = 'shared-secret';
    const fetchMock = stubFetch();
    await api.price({ material: { name: 'Basin tap', normalizedName: 'basin tap', spec: null, brand: null, unit: 'each' }, region: 'US', currency: 'USD' } as never);
    const headers = headersOf(fetchMock);
    expect(headers.authorization).toBe('Bearer shared-secret');
    expect(headers['content-type']).toBe('application/json');
  });
});

describe('friendlyError', () => {
  it('explains a 401 instead of telling the user to check the server is running', () => {
    const message = friendlyError(new ApiError('nope', 401, 'unauthorized'));
    expect(message).toMatch(/not authorised/i);
    expect(message).not.toMatch(/still running|check it's running/i);
  });
});

describe('apiBaseUrl', () => {
  const original = process.env.EXPO_PUBLIC_API_URL;
  const originalOS = Platform.OS;

  // jest-expo runs the native platform by default; these cases are about the web build.
  beforeEach(() => Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true }));

  const setLocation = (href: string) => {
    Object.defineProperty(window, 'location', { value: new URL(href), writable: true, configurable: true });
  };

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOS, configurable: true });
    if (original === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = original;
  });

  it('is same-origin when deployed on the default port', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    setLocation('https://quoteworthy.example.workers.dev/');
    expect(apiBaseUrl()).toBe('https://quoteworthy.example.workers.dev');
  });

  it('points at the separate API process when served from a dev port', () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    setLocation('https://192.168.1.5:8081/');
    expect(apiBaseUrl()).toBe('https://192.168.1.5:8787');
  });

  it('lets EXPO_PUBLIC_API_URL override either, without a trailing slash', () => {
    process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com/';
    setLocation('https://quoteworthy.example.workers.dev/');
    expect(apiBaseUrl()).toBe('https://api.example.com');
  });
});
