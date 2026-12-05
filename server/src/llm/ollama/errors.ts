export type OllamaErrorKind = 'unreachable' | 'auth' | 'http' | 'timeout' | 'invalid';

export class OllamaError extends Error {
  constructor(message: string, readonly kind: OllamaErrorKind) {
    super(message);
    this.name = 'OllamaError';
  }
}

export const errorText = (err: unknown): string => (err instanceof Error ? err.message : String(err));
