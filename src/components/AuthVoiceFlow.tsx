import React, { useCallback, useEffect, useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { VoiceService } from '../services/voice/VoiceService';
import { colors } from '../theme/colors';

const LISTEN_TIME = 4000;

type Step = {
  message: string;
  keywords: string[][];
  fallbackMessage: string;
};

type Props = {
  steps: Step[];
  onResult: (choiceIndex: number) => void;
  onCancel: () => void;
  visible: boolean;
};

export function AuthVoiceFlow({ steps, onResult, onCancel, visible }: Props) {
  const activeRef = useRef(true);
  const svcRef = useRef<VoiceService | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stepRef = useRef(0);

  const cleanup = useCallback(() => {
    activeRef.current = false;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    svcRef.current?.destroy();
    svcRef.current = null;
  }, []);

  const stopAndTranscribe = useCallback(async () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const svc = svcRef.current;
    if (!svc) return;
    svcRef.current = null;
    const uri = await svc.stopListening();
    if (uri) await svc.transcribe(uri);
  }, []);

  const startListening = useCallback(() => {
    if (!activeRef.current) return;
    const idx = stepRef.current;
    const step = steps[idx];
    if (!step) { onCancel(); return; }

    const svc = new VoiceService({
      onTranscriptionComplete(raw) {
        if (!activeRef.current) return;
        cleanup();
        const lower = raw.toLowerCase().trim();

        // Cancel words → onCancel
        if (!lower || /\b(stop|exit|cancel)\b/.test(lower) || lower === 'no') {
          onCancel();
          return;
        }

        // Check each keyword group
        for (let i = 0; i < step.keywords.length; i++) {
          if (step.keywords[i].some((k) => lower.includes(k))) {
            // If this is not the last step, advance
            if (idx + 1 < steps.length) {
              stepRef.current = idx + 1;
              const nextStep = steps[idx + 1];
              Speech.speak(nextStep.message, { rate: 0.85, onDone: startListening });
            } else {
              // Last step → fire result
              onResult(i);
            }
            return;
          }
        }

        // No match → retry
        Speech.speak(step.fallbackMessage, { rate: 0.85, onDone: startListening });
      },
      onError() { cleanup(); onCancel(); },
    });
    svcRef.current = svc;
    svc.startListening();
    timerRef.current = setTimeout(stopAndTranscribe, LISTEN_TIME);
  }, [steps, onResult, onCancel, cleanup, stopAndTranscribe]);

  useEffect(() => {
    if (!visible) { cleanup(); return; }
    activeRef.current = true;
    stepRef.current = 0;
    const t = setTimeout(() => {
      if (!activeRef.current) return;
      Speech.speak(steps[0].message, { rate: 0.85, onDone: startListening });
    }, 600);
    return () => { clearTimeout(t); cleanup(); };
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!visible) return null;

  return (
    <View style={styles.banner}>
      <Ionicons name="ear-outline" size={22} color={colors.white} />
      <Text style={styles.text}>Listening</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#1A1A2E', padding: 14, borderRadius: 14, marginBottom: 16 },
  text: { color: colors.white, fontSize: 14, fontWeight: '600', flex: 1 },
});
