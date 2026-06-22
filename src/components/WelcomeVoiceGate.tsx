import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { VoiceService } from '../services/voice/VoiceService';
import { colors } from '../theme/colors';

// How long (ms) to wait for the user to speak before auto-stopping
const LISTEN_MS = 6000;

type Phase =
  | 'idle'          // not started
  | 'asking'        // TTS playing "Do you need help?"
  | 'listening'     // mic open, waiting for answer
  | 'done';         // choice made, hiding

export type VoiceGateChoice = 'login' | 'register' | 'skip';

type Props = {
  /** Called when the user makes a choice (or says skip/no/timeout) */
  onChoice: (choice: VoiceGateChoice) => void;
};

export function WelcomeVoiceGate({ onChoice }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [step, setStep] = useState<1 | 2>(1); // 1 = help?, 2 = login or register?
  const svcRef = useRef<VoiceService | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(true);

  /* ------------------------------------------------------------------ */
  /* Cleanup                                                              */
  /* ------------------------------------------------------------------ */
  const cleanup = useCallback(() => {
    activeRef.current = false;
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    Speech.stop();
    svcRef.current?.destroy();
    svcRef.current = null;
  }, []);

  useEffect(() => () => { cleanup(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------------------------ */
  /* Core: stop mic → transcribe                                         */
  /* ------------------------------------------------------------------ */
  const stopAndTranscribe = useCallback(async () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
    const svc = svcRef.current;
    if (!svc) return;
    svcRef.current = null;
    const uri = await svc.stopListening();
    if (uri) await svc.transcribe(uri);
  }, []);

  /* ------------------------------------------------------------------ */
  /* Open mic for `currentStep`                                          */
  /* ------------------------------------------------------------------ */
  const listen = useCallback((currentStep: 1 | 2) => {
    if (!activeRef.current) return;
    setPhase('listening');

    const svc = new VoiceService({
      onTranscriptionComplete(raw) {
        if (!activeRef.current) return;
        cleanup();
        const lower = raw.toLowerCase().trim();

        if (currentStep === 1) {
          // ── Step 1: "Do you need help?" ──────────────────────────
          const isYes =
            lower.includes('yes') ||
            lower.includes('yeah') ||
            lower.includes('yep') ||
            lower.includes('sure') ||
            lower.includes('help') ||
            lower.includes('please');

          if (isYes) {
            // Move to step 2
            activeRef.current = true;
            setStep(2);
            setPhase('asking');
            Speech.speak(
              'Where do you want to go? Say Login or Register.',
              { rate: 0.85, onDone: () => listen(2) },
            );
          } else {
            // "no" / unclear → skip voice
            setPhase('done');
            onChoice('skip');
          }
        } else {
          // ── Step 2: "Login or Register?" ─────────────────────────
          const isLogin =
            lower.includes('login') ||
            lower.includes('log in') ||
            lower.includes('sign in') ||
            lower.includes('signin');
          const isRegister =
            lower.includes('register') ||
            lower.includes('create') ||
            lower.includes('signup') ||
            lower.includes('sign up') ||
            lower.includes('new account');

          if (isLogin) {
            setPhase('done');
            onChoice('login');
          } else if (isRegister) {
            setPhase('done');
            onChoice('register');
          } else {
            // Retry step 2
            activeRef.current = true;
            setPhase('asking');
            Speech.speak(
              'Please say Login to sign in, or Register to create an account.',
              { rate: 0.85, onDone: () => listen(2) },
            );
          }
        }
      },
      onError() {
        cleanup();
        setPhase('done');
        onChoice('skip');
      },
    });

    svcRef.current = svc;
    svc.startListening();
    timerRef.current = setTimeout(stopAndTranscribe, LISTEN_MS);
  }, [cleanup, onChoice, stopAndTranscribe]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ------------------------------------------------------------------ */
  /* Start the gate                                                      */
  /* ------------------------------------------------------------------ */
  const start = useCallback(() => {
    if (phase !== 'idle') return;
    activeRef.current = true;
    setStep(1);
    setPhase('asking');
    Speech.speak('Hello! Do you need voice assistance?', {
      rate: 0.85,
      onDone: () => listen(1),
    });
  }, [phase, listen]);

  /* ------------------------------------------------------------------ */
  /* Skip / dismiss                                                      */
  /* ------------------------------------------------------------------ */
  const skip = useCallback(() => {
    cleanup();
    setPhase('done');
    onChoice('skip');
  }, [cleanup, onChoice]);

  /* ------------------------------------------------------------------ */
  /* Auto-start after mount                                              */
  /* ------------------------------------------------------------------ */
  useEffect(() => {
    const t = setTimeout(start, 800);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'done') return null;

  /* ------------------------------------------------------------------ */
  /* UI                                                                  */
  /* ------------------------------------------------------------------ */
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        {phase === 'listening' ? (
          <ActivityIndicator size="small" color={colors.white} style={styles.icon} />
        ) : (
          <Ionicons name="ear-outline" size={22} color={colors.white} style={styles.icon} />
        )}

        <View style={styles.textCol}>
          <Text style={styles.title}>
            {phase === 'listening'
              ? 'Listening…'
              : step === 1
              ? 'Do you need voice assistance?'
              : 'Login or Register?'}
          </Text>
          <Text style={styles.sub}>
            {step === 1
              ? 'Say "yes" or "no"'
              : 'Say "Login" or "Register"'}
          </Text>
        </View>

        <TouchableOpacity onPress={skip} style={styles.closeBtn} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Ionicons name="close" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      {/* Manual quick-pick buttons */}
      {step === 2 && (
        <View style={styles.quickRow}>
          <TouchableOpacity
            style={styles.quickBtn}
            onPress={() => { cleanup(); setPhase('done'); onChoice('login'); }}
          >
            <Text style={styles.quickBtnText}>Login</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.quickBtn, styles.quickBtnAlt]}
            onPress={() => { cleanup(); setPhase('done'); onChoice('register'); }}
          >
            <Text style={styles.quickBtnText}>Register</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    padding: 16,
    marginBottom: 20,
    gap: 12,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { marginRight: 2 },
  textCol: { flex: 1 },
  title: { color: colors.white, fontSize: 15, fontWeight: '600' },
  sub: { color: '#AAAACC', fontSize: 12, marginTop: 2 },
  closeBtn: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderRadius: 20,
    padding: 4,
  },
  quickRow: { flexDirection: 'row', gap: 10 },
  quickBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  quickBtnAlt: { backgroundColor: '#4A4A6A' },
  quickBtnText: { color: colors.white, fontWeight: '600', fontSize: 14 },
});
