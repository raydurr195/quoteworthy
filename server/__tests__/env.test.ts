import { readEnv } from '../src/env';

describe('readEnv', () => {
  it('picks mock without an Anthropic key and live with one', () => {
    expect(readEnv({}).mode).toBe('mock');
    expect(readEnv({ ANTHROPIC_API_KEY: 'sk' }).mode).toBe('live');
    expect(readEnv({}).ollama).toBeNull();
  });

  it('leaves the API token and CORS origins unset by default', () => {
    const env = readEnv({});
    expect(env.apiToken).toBeUndefined();
    expect(env.allowedOrigins).toEqual([]);
  });

  it('reads an API token, treating whitespace as unset', () => {
    expect(readEnv({ API_TOKEN: 'secret' }).apiToken).toBe('secret');
    expect(readEnv({ API_TOKEN: '   ' }).apiToken).toBeUndefined();
  });

  it('splits allowed origins, trimming blanks and trailing slashes', () => {
    expect(readEnv({ ALLOWED_ORIGINS: 'https://a.example/, https://b.example ,' }).allowedOrigins).toEqual([
      'https://a.example',
      'https://b.example',
    ]);
  });

  it('warns but does not throw when live mode has no API token', () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    expect(readEnv({ ANTHROPIC_API_KEY: 'sk' }).apiToken).toBeUndefined();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('API_TOKEN'));
    warn.mockRestore();
  });

  it('treats an empty LLM_MODE as unset', () => {
    expect(readEnv({ LLM_MODE: '' }).mode).toBe('mock');
  });

  it('rejects an unknown mode', () => {
    expect(() => readEnv({ LLM_MODE: 'openai' })).toThrow(/live, mock or ollama/);
  });

  it('requires a model and a web search key for ollama', () => {
    expect(() => readEnv({ LLM_MODE: 'ollama' })).toThrow(/OLLAMA_MODEL and OLLAMA_API_KEY/);
    expect(() => readEnv({ LLM_MODE: 'ollama', OLLAMA_MODEL: 'local-test' })).toThrow(/requires OLLAMA_API_KEY/);
  });

  it('reads ollama settings with local defaults', () => {
    const custom = readEnv({ LLM_MODE: 'ollama', OLLAMA_MODEL: 'local-test', OLLAMA_API_KEY: 'k', OLLAMA_URL: 'http://127.0.0.1:11434/' });
    expect(custom.ollama).toEqual({ url: 'http://127.0.0.1:11434', model: 'local-test', apiKey: 'k', webUrl: 'https://ollama.com' });
    expect(readEnv({ LLM_MODE: 'ollama', OLLAMA_MODEL: 'local-test', OLLAMA_API_KEY: 'k' }).ollama?.url).toBe('http://localhost:11434');
  });

  it('reads the optional think and context settings', () => {
    const base = { LLM_MODE: 'ollama', OLLAMA_MODEL: 'local-test', OLLAMA_API_KEY: 'k' };
    expect(readEnv(base).ollama).not.toHaveProperty('think');
    expect(readEnv(base).ollama).not.toHaveProperty('numCtx');
    expect(readEnv({ ...base, OLLAMA_THINK: 'off' }).ollama?.think).toBe(false);
    expect(readEnv({ ...base, OLLAMA_THINK: 'high' }).ollama?.think).toBe('high');
    expect(readEnv({ ...base, OLLAMA_NUM_CTX: '8192' }).ollama?.numCtx).toBe(8192);
    expect(() => readEnv({ ...base, OLLAMA_THINK: 'maybe' })).toThrow(/OLLAMA_THINK/);
    expect(() => readEnv({ ...base, OLLAMA_NUM_CTX: '100' })).toThrow(/OLLAMA_NUM_CTX/);
  });

  it('leaves TLS off unless both cert and key are given', () => {
    expect(readEnv({}).tls).toBeNull();
    expect(readEnv({ TLS_CERT: '  ', TLS_KEY: '' }).tls).toBeNull();
    expect(readEnv({ TLS_CERT: 'certs/dev-cert.pem', TLS_KEY: 'certs/dev-key.pem' }).tls).toEqual({
      certPath: 'certs/dev-cert.pem',
      keyPath: 'certs/dev-key.pem',
    });
  });

  it('rejects half a TLS pair', () => {
    expect(() => readEnv({ TLS_CERT: 'certs/dev-cert.pem' })).toThrow(/requires TLS_KEY/);
    expect(() => readEnv({ TLS_KEY: 'certs/dev-key.pem' })).toThrow(/requires TLS_CERT/);
  });
});
