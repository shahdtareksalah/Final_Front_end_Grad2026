import { useState, useEffect, useCallback } from 'react';
import { voiceService, VoiceState } from '../services/VoiceService';

export function useVoice() {
  const [voiceState, setVoiceState] = useState<VoiceState>('idle');
  const [recognizedText, setRecognizedText] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  /**
   * Clears the current recognized transcription and error states.
   */
  const clearState = useCallback(() => {
    setRecognizedText('');
    setError(null);
  }, []);

  /**
   * Triggers speech capture using VoiceService.
   */
  const startListening = useCallback((languageCode = 'en-US') => {
    setError(null);
    voiceService.startListening(
      (text) => {
        setRecognizedText(text);
      },
      (errMessage) => {
        setError(errMessage);
        setVoiceState('error');
      },
      (state) => {
        setVoiceState(state);
      },
      languageCode
    );
  }, []);

  /**
   * Gracefully stops speech capture, allowing the engine to parse remaining buffer.
   */
  const stopListening = useCallback(async () => {
    await voiceService.stopListening();
  }, []);

  /**
   * Instantly aborts the speech capture session.
   */
  const cancelListening = useCallback(async () => {
    await voiceService.cancelListening();
  }, []);

  // Automate cleanup on component unmount
  useEffect(() => {
    return () => {
      console.log('[useVoice Hook] Component unmounting, destroying voice session');
      voiceService.destroy();
    };
  }, []);

  return {
    isListening: voiceState === 'listening' || voiceState === 'recognizing',
    voiceState,
    recognizedText,
    error,
    startListening,
    stopListening,
    cancelListening,
    clearState,
  };
}
