import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { VoiceService } from '../services/voice/VoiceService';
import { colors } from '../theme/colors';
import type { VoiceServiceStatus } from '../types/voice';

type VoiceRecorderProps = {
  onTranscriptionComplete: (text: string) => void;
  onError?: (error: string) => void;
};

function toDisplayState(s: VoiceServiceStatus): 'idle' | 'recording' | 'transcribing' | 'done' | 'error' {
  switch (s) {
    case 'recording': return 'recording';
    case 'transcribing': return 'transcribing';
    case 'done': return 'done';
    case 'error': return 'error';
    default: return 'idle';
  }
}

export function VoiceRecorder({ onTranscriptionComplete, onError }: VoiceRecorderProps) {
  const serviceRef = useRef<VoiceService | null>(null);
  const [displayState, setDisplayState] = useState<'idle' | 'recording' | 'transcribing' | 'done' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const audioUriRef = useRef<string | null>(null);

  useEffect(() => {
    const service = new VoiceService({
      onStateChange: (s) => setDisplayState(toDisplayState(s)),
      onTranscriptionComplete: (text) => {
        audioUriRef.current = null;
        onTranscriptionComplete(text);
      },
      onError: (msg) => {
        audioUriRef.current = null;
        setErrorMsg(msg);
        onError?.(msg);
      },
    });
    serviceRef.current = service;
    return () => service.destroy();
  }, []);

  const handleRecord = async () => {
    setErrorMsg(null);
    audioUriRef.current = null;
    await serviceRef.current?.startListening();
  };

  const handleStop = async () => {
    const uri = await serviceRef.current?.stopListening();
    if (uri) {
      audioUriRef.current = uri;
      await serviceRef.current?.transcribe(uri);
    }
  };

  const handleCancel = () => {
    serviceRef.current?.cancelListening();
    audioUriRef.current = null;
    setErrorMsg(null);
  };

  if (displayState === 'recording') {
    return (
      <View style={styles.container}>
        <TouchableOpacity style={styles.stopButton} onPress={handleStop}>
          <Ionicons name="stop-circle" size={64} color={colors.error} />
          <Text style={styles.statusLabel}>Recording... tap to stop</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (displayState === 'transcribing') {
    return (
      <View style={styles.container}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.statusLabel}>Transcribing...</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <TouchableOpacity style={styles.recordButton} onPress={handleRecord}>
        <Ionicons name="mic" size={64} color={colors.white} />
        <Text style={styles.statusLabel}>
          {displayState === 'error' ? 'Tap to try again' : 'Tap to record'}
        </Text>
      </TouchableOpacity>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
          <TouchableOpacity onPress={handleCancel}>
            <Text style={styles.retryLink}>Dismiss</Text>
          </TouchableOpacity>
        </View>
      )}

      {displayState === 'done' && (
        <TouchableOpacity onPress={handleCancel}>
          <Text style={styles.againLink}>Record again</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 16 },
  center: { alignItems: 'center', gap: 12 },
  recordButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopButton: {
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: colors.cardDark,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.error,
  },
  statusLabel: { color: colors.textSecondary, fontSize: 14, marginTop: 4 },
  errorBox: {
    backgroundColor: colors.cardDark,
    padding: 12,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  errorText: { color: colors.error, flex: 1, fontSize: 13 },
  retryLink: { color: colors.info, fontWeight: '600' },
  againLink: { color: colors.info, fontSize: 14 },
});
