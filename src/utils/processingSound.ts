import { useRef, useCallback, useEffect, useState } from 'react';
import { Audio } from 'expo-av';
import * as Speech from 'expo-speech';

function generateProcessingTone(): string {
  const sampleRate = 22050;
  const duration = 0.5;
  const numSamples = Math.floor(sampleRate * duration);
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const w = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  w(36, 'data');
  view.setUint32(40, dataSize, true);

  const samples = new Int16Array(buffer, 44, numSamples);
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const env = t < 0.15 ? t / 0.15 : t > 0.35 ? (0.5 - t) / 0.15 : 1.0;
    const freq = t < 0.25 ? 660 : 520;
    samples[i] = Math.round(6000 * env * Math.sin(2 * Math.PI * freq * t));
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}

export function useProcessingSound() {
  const soundRef = useRef<Audio.Sound | null>(null);
  const toneUriRef = useRef<string>('');
  const [processing, setProcessing] = useState(false);

  if (!toneUriRef.current) {
    toneUriRef.current = generateProcessingTone();
  }

  const announceAndStart = useCallback(async (featureName: string) => {
    if (soundRef.current) {
      try { await soundRef.current.stopAsync(); await soundRef.current.unloadAsync(); } catch {}
      soundRef.current = null;
    }
    Speech.speak(`Detecting ${featureName}`);
    setProcessing(true);
    try {
      const uri = toneUriRef.current;
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true, isLooping: true, volume: 0.35 }
      );
      soundRef.current = sound;
    } catch {}
  }, []);

  const stopProcessing = useCallback(async () => {
    setProcessing(false);
    if (soundRef.current) {
      try { await soundRef.current.stopAsync(); await soundRef.current.unloadAsync(); } catch {}
      soundRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync().catch(() => {});
      }
    };
  }, []);

  return { announceAndStart, stopProcessing, processing };
}
