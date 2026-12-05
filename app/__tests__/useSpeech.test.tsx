import { renderHook } from '@testing-library/react-native';

jest.mock('expo-speech-recognition', () => {
  throw new Error('native module missing (Expo Go)');
});

describe('useSpeech without a recogniser', () => {
  it('reports unsupported instead of crashing', () => {
    const { useSpeech } = require('@/speech/useSpeech') as typeof import('@/speech/useSpeech');
    const { result } = renderHook(() => useSpeech());
    expect(result.current.supported).toBe(false);
    expect(result.current.listening).toBe(false);
  });
});
