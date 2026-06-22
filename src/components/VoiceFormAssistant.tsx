import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Speech from 'expo-speech';
import { VoiceService } from '../services/voice/VoiceService';
import { normalizeEmail } from '../services/voice/normalizeEmail';
import { colors } from '../theme/colors';

const FIELD_TIMEOUT   = 9000;   // default field recording window
const EMAIL_TIMEOUT   = 14000;  // email needs extra time for "dot com"
const CONFIRM_TIMEOUT = 7000;   // "say continue or redo"
const MIC_DELAY_MS    = 400;    // wait after TTS before opening mic (avoids echo)

export type AssistantField = {
  key: string;
  prompt: string;
  process?: (text: string) => string;
  /** Override the default recording window for this field (ms) */
  timeoutMs?: number;
};

type Props = {
  fields: AssistantField[];
  onFieldUpdate: (key: string, value: string) => void;
  onComplete: () => void;
  roleMap?: Record<string, string>;
  autoStart?: boolean;
  prelude?: string;
};

type Phase = 'idle' | 'prompting' | 'listening' | 'confirming' | 'done';

/* ─────────────────────────────────────────────────────────────────────── */
/* Helpers                                                                  */
/* ─────────────────────────────────────────────────────────────────────── */
function parseRole(raw: string, roleMap: Record<string, string>): string | null {
  const lower = raw.toLowerCase().trim();

  // Accept spoken numbers: "1", "one", "2", "two", etc.
  const NUMBER_MAP: Record<string, string> = {
    '1': 'visually_impaired', one: 'visually_impaired',
    '2': 'child',             two: 'child',
    '3': 'parent',            three: 'parent',
    '4': 'admin',             four: 'admin',
  };
  for (const [spoken, roleId] of Object.entries(NUMBER_MAP)) {
    const re = new RegExp(`\\b${spoken}\\b`, 'i');
    if (re.test(lower)) return roleId;
  }

  // Accept keyword matches from the roleMap
  // Sort longest key first so "visually impaired" beats "visual"
  const sorted = Object.entries(roleMap).sort((a, b) => b[0].length - a[0].length);
  for (const [keyword, roleId] of sorted) {
    if (lower.includes(keyword)) return roleId;
  }

  return null;
}

function roleDisplayName(roleId: string): string {
  return roleId.replace(/_/g, ' ');
}

export function VoiceFormAssistant({
  fields,
  onFieldUpdate,
  onComplete,
  roleMap,
  autoStart,
  prelude,
}: Props) {
  /* ── display state only ──────────────────────────────────────────── */
  const [phase, setPhase]         = useState<Phase>('idle');
  const [displayIdx, setDisplayIdx] = useState(0);
  const [lastValue, setLastValue] = useState('');

  /* ── mutable refs – safe to read inside async callbacks ─────────── */
  const activeRef  = useRef(true);
  const stepRef    = useRef(0);           // current field index
  const svcRef     = useRef<VoiceService | null>(null);
  const timerRef   = useRef<ReturnType<typeof setTimeout> | null>(null);

  /* Forward refs so processField/listen can call each other recursively
     without stale closure issues */
  const listenRef        = useRef<(ms: number) => void>(() => {});
  const processFieldRef  = useRef<(raw: string) => void>(() => {});
  const confirmRef       = useRef<(raw: string, value: string) => void>(() => {});

  /* ── utilities ───────────────────────────────────────────────────── */
  const clearTimer = () => {
    if (timerRef.current) { clearTimeout(timerRef.current); timerRef.current = null; }
  };

  const speak = (text: string, onDone?: () => void) => {
    Speech.speak(text, { rate: 0.85, onDone });
  };

  // fullStop: completely halts everything — safe to call from any ref callback
  // Uses only refs so it's never stale, unlike useCallback.
  const fullStop = () => {
    activeRef.current = false;
    clearTimer();
    Speech.stop();
    if (svcRef.current) {
      svcRef.current.destroy();
      svcRef.current = null;
    }
    setPhase('idle');
  };

  const stopAndTranscribe = useCallback(async () => {
    clearTimer();
    const svc = svcRef.current;
    if (!svc) return;
    svcRef.current = null;
    const uri = await svc.stopListening();
    if (uri) await svc.transcribe(uri);
  }, []);

  /* ── listen: open mic and call a result handler ──────────────────── */
  // Waits MIC_DELAY_MS before opening the mic so TTS echo doesn't get captured.
  const openMic = (ms: number, onResult: (raw: string) => void) => {
    if (!activeRef.current) return;
    setPhase('listening');
    const startMic = () => {
      if (!activeRef.current) return;
      const svc = new VoiceService({
        onTranscriptionComplete(raw) {
          clearTimer();
          svcRef.current = null;
          onResult(raw);
        },
        onError(msg) {
          clearTimer();
          svcRef.current = null;
          speak(`Sorry, ${msg}. Trying again.`, () =>
            setTimeout(() => openMic(ms, onResult), MIC_DELAY_MS),
          );
        },
      });
      svcRef.current = svc;
      svc.startListening();
      timerRef.current = setTimeout(stopAndTranscribe, ms);
    };
    setTimeout(startMic, MIC_DELAY_MS);
  };

  /* We keep listenRef current so processFieldRef can call it after re-assignment */
  listenRef.current = (ms: number) => openMic(ms, processFieldRef.current);

  /* ── confirm step ─────────────────────────────────────────────────── */
  // Strategy: ONLY advance on clear YES words.
  // Everything else (redo, no, wrong, silence, unclear) → re-prompt same field.
  // This is far more robust than trying to enumerate every "redo" word.
  confirmRef.current = (raw: string, value: string) => {
    if (!activeRef.current) return;
    const idx   = stepRef.current;
    const field = fields[idx];
    const lower = raw.toLowerCase().trim();
    const fieldMs = field.timeoutMs ?? (field.key === 'email' ? EMAIL_TIMEOUT : FIELD_TIMEOUT);

    // Hard stop — fully tears down TTS + mic + timer
    if (/\b(stop|skip|cancel|exit)\b/.test(lower)) {
      fullStop();
      return;
    }

    // Advance ONLY on explicit YES words
    const isYes =
      lower.includes('yes')      || lower.includes('continue') ||
      lower.includes('ok')       || lower.includes('okay')     ||
      lower.includes('correct')  || lower.includes('right')    ||
      lower.includes('confirm')  || lower.includes('good')     ||
      lower.includes('sure')     || lower.includes('keep')     ||
      lower.includes('next')     || lower.includes('proceed');

    if (isYes) {
      const nextIdx = idx + 1;
      if (nextIdx >= fields.length) {
        setPhase('done');
        speak('All fields filled. Review below and tap Create Account when ready.');
        onComplete();
      } else {
        stepRef.current = nextIdx;
        setDisplayIdx(nextIdx);
        setLastValue('');
        setPhase('prompting');
        const nextField = fields[nextIdx];
        const nextMs = nextField.timeoutMs ?? (nextField.key === 'email' ? EMAIL_TIMEOUT : FIELD_TIMEOUT);
        speak(nextField.prompt, () => listenRef.current(nextMs));
      }
      return;
    }

    // EVERYTHING ELSE → retry the same field (redo, no, wrong, unclear, silence)
    setPhase('prompting');
    speak(`Let's try again. ${field.prompt}`, () => listenRef.current(fieldMs));
  };


  /* ── process a transcription for the CURRENT field ──────────────── */
  processFieldRef.current = (raw: string) => {
    if (!activeRef.current) return;
    const idx   = stepRef.current;
    const field = fields[idx];
    if (!field) return;

    const lower = raw.toLowerCase().trim();

    // Stop keywords — fully tears down TTS + mic + timer
    if (/\b(stop|skip|cancel|exit)\b/.test(lower)) {
      fullStop();
      return;
    }

    // Empty transcript → retry same field
    if (!lower) {
      const fieldMs = field.timeoutMs ?? (field.key === 'email' ? EMAIL_TIMEOUT : FIELD_TIMEOUT);
      speak('I did not catch that. Please say it again.', () => listenRef.current(fieldMs));
      return;
    }

    /* ── normalize value per field ─── */
    let value = raw.trim();
    const fieldMs = field.timeoutMs ?? (field.key === 'email' ? EMAIL_TIMEOUT : FIELD_TIMEOUT);

    if (field.key === 'role') {
      const mapped = parseRole(raw, roleMap ?? {});
      if (!mapped) {
        speak(
          'I did not recognize that role. ' + field.prompt,
          () => listenRef.current(fieldMs),
        );
        return;
      }
      value = mapped;
    } else if (field.key === 'email') {
      value = normalizeEmail(raw);
    } else if (field.process) {
      value = field.process(raw);
    }

    if (!value) {
      speak('I did not catch that. Please say it again.', () => listenRef.current(fieldMs));
      return;
    }

    // Update the form field
    onFieldUpdate(field.key, value);
    const displayValue = field.key === 'role' ? roleDisplayName(value) : value;
    setLastValue(displayValue);

    // Ask for confirmation
    setPhase('confirming');
    speak(
      `You said: ${displayValue}. Say YES to keep it, or say anything else to try again.`,
      () => openMic(CONFIRM_TIMEOUT, (confirmRaw) => confirmRef.current(confirmRaw, value)),
    );
  };

  /* ── stop assistant (also used by the tap button) ───────────────── */
  const stop = useCallback(() => {
    activeRef.current = false;
    clearTimer();
    Speech.stop();
    if (svcRef.current) { svcRef.current.destroy(); svcRef.current = null; }
    setPhase('idle');
  }, []);

  /* ── start / restart ─────────────────────────────────────────────── */
  const startAssistant = useCallback(() => {
    activeRef.current = true;
    stepRef.current   = 0;
    setDisplayIdx(0);
    setLastValue('');
    setPhase('prompting');

    const firstField = fields[0];
    const firstMs = firstField.timeoutMs ?? (firstField.key === 'email' ? EMAIL_TIMEOUT : FIELD_TIMEOUT);
    const begin = () => speak(firstField.prompt, () => listenRef.current(firstMs));
    prelude ? speak(prelude, begin) : begin();
  }, [prelude, fields]); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── auto-start ──────────────────────────────────────────────────── */
  useEffect(() => {
    if (autoStart) {
      const t = setTimeout(startAssistant, 500);
      return () => clearTimeout(t);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ── cleanup on unmount ──────────────────────────────────────────── */
  useEffect(() => {
    return () => {
      activeRef.current = false;
      clearTimer();
      Speech.stop();
      svcRef.current?.destroy();
    };
  }, []);

  /* ── render ──────────────────────────────────────────────────────── */
  if (phase === 'idle') {
    return (
      <View style={styles.container}>
        <TouchableOpacity style={styles.startButton} onPress={startAssistant} activeOpacity={0.8}>
          <Ionicons name="mic-outline" size={24} color={colors.white} />
          <Text style={styles.startText}>Start Voice Assistant</Text>
        </TouchableOpacity>
        <Text style={styles.hint}>Say "stop" or "skip" to cancel at any time.</Text>
      </View>
    );
  }

  if (phase === 'done') {
    return (
      <View style={styles.container}>
        <View style={styles.doneRow}>
          <Ionicons name="checkmark-circle" size={22} color={colors.success} />
          <Text style={styles.doneText}>Done — edit any field below if needed</Text>
        </View>
        <TouchableOpacity
          onPress={() => { setPhase('idle'); setTimeout(startAssistant, 300); }}
          style={styles.restartLink}
        >
          <Text style={styles.restartText}>Redo voice assistant</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const field = fields[displayIdx];

  return (
    <View style={styles.container}>
      <View style={styles.activeCard}>

        {/* Status row */}
        <View style={styles.activeHeader}>
          {phase === 'listening' ? (
            <>
              <ActivityIndicator size="small" color={colors.white} />
              <Text style={styles.activeStatus}>Listening…</Text>
            </>
          ) : phase === 'confirming' ? (
            <>
              <Ionicons name="mic-outline" size={20} color="#A0F0A0" />
              <Text style={styles.activeStatus}>Say YES to keep · anything else = try again</Text>
            </>
          ) : (
            <>
              <Ionicons name="volume-high" size={20} color={colors.white} />
              <Text style={styles.activeStatus}>
                Step {displayIdx + 1} of {fields.length}
              </Text>
            </>
          )}
        </View>

        {/* Current field prompt + captured value */}
        <Text style={styles.fieldPrompt}>{field?.prompt}</Text>
        {lastValue ? <Text style={styles.fieldValue}>"{lastValue}"</Text> : null}

        {/* ── Always-visible STOP button ──────────────────────────── */}
        <TouchableOpacity style={styles.stopBar} onPress={stop} activeOpacity={0.8}>
          <Ionicons name="stop-circle-outline" size={18} color="#FF6B6B" />
          <Text style={styles.stopBarText}>Stop assistant</Text>
        </TouchableOpacity>

      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: 16 },
  startButton: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, backgroundColor: colors.primary, paddingVertical: 14, borderRadius: 14,
  },
  startText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  hint: { color: colors.textSecondary, fontSize: 12, textAlign: 'center', marginTop: 8 },
  activeCard: { backgroundColor: '#1A1A2E', borderRadius: 14, padding: 16, gap: 8 },
  activeHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  activeStatus: { color: colors.white, fontSize: 13, flex: 1 },
  fieldPrompt: { color: '#CCCCDD', fontSize: 14, marginTop: 4 },
  fieldValue: { color: colors.white, fontSize: 16, fontWeight: '600' },
  // Always-visible stop bar — works at any phase (TTS, listening, confirming)
  stopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FF6B6B',
    backgroundColor: 'rgba(255,107,107,0.12)',
  },
  stopBarText: { color: '#FF6B6B', fontSize: 14, fontWeight: '600' },
  doneRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  doneText: { color: colors.success, fontSize: 14, flex: 1 },
  restartLink: { alignSelf: 'flex-start', marginTop: 8 },
  restartText: { color: colors.info, fontSize: 13, fontWeight: '600' },
});
