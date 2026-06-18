import { useRef, useCallback, useEffect, useState } from 'react';
import { Audio } from 'expo-av';
import { LightSensor } from 'expo-sensors';

function generateBaseWav(): string {
  const sampleRate = 44100;
  const baseFreq = 1000;
  const duration = 0.5;
  const numSamples = Math.floor(sampleRate * duration);

  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const w = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
  };
  w(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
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
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const quarter = Math.sin(2 * Math.PI * baseFreq * t);
    const harmonic = 0.2 * Math.sin(2 * Math.PI * baseFreq * 2 * t);
    const sample = 0.35 * (quarter + harmonic);
    view.setInt16(44 + i * 2, Math.round(sample * 30000), true);
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return 'data:audio/wav;base64,' + btoa(binary);
}

function luxToRate(lux: number): number {
  if (lux <= 0) return 0.05;
  const logLux = Math.log10(Math.max(lux, 1));
  const fraction = Math.min(1, Math.max(0, logLux / 4));
  return 0.05 + fraction * 2.95;
}

export function useLightSonification() {
  const soundRef = useRef<Audio.Sound | null>(null);
  const subscriptionRef = useRef<any>(null);
  const baseUriRef = useRef<string>('');
  const [isActive, setIsActive] = useState(false);
  const [lux, setLux] = useState(0);
  const [available, setAvailable] = useState<boolean | null>(null);

  if (!baseUriRef.current) {
    baseUriRef.current = generateBaseWav();
  }

  useEffect(() => {
    LightSensor.isAvailableAsync()
      .then(setAvailable)
      .catch(() => setAvailable(false));
  }, []);

  const start = useCallback(async () => {
    try {
      const uri = baseUriRef.current;
      const { sound } = await Audio.Sound.createAsync(
        { uri },
        { shouldPlay: true, isLooping: true, volume: 0.5 }
      );
      soundRef.current = sound;
      await sound.setRateAsync(0.5, false);
      setIsActive(true);

      LightSensor.setUpdateInterval(200);
      const sub = LightSensor.addListener((measurement: any) => {
        const illuminance =
          typeof measurement === 'number'
            ? measurement
            : measurement?.illuminance ?? 0;
        setLux(illuminance);
        if (soundRef.current) {
          const rate = luxToRate(illuminance);
          soundRef.current.setRateAsync(rate, false).catch(() => {});
        }
      });
      subscriptionRef.current = sub;
    } catch (e) {
      console.error('Light sonification start error', e);
    }
  }, []);

  const stop = useCallback(async () => {
    if (subscriptionRef.current) {
      try { subscriptionRef.current.remove(); } catch {}
      subscriptionRef.current = null;
    }
    if (soundRef.current) {
      try {
        await soundRef.current.stopAsync();
        await soundRef.current.unloadAsync();
      } catch {}
      soundRef.current = null;
    }
    setIsActive(false);
    setLux(0);
  }, []);

  useEffect(() => {
    return () => {
      try { subscriptionRef.current?.remove(); } catch {}
      soundRef.current?.unloadAsync().catch(() => {});
    };
  }, []);

  return { start, stop, isActive, lux, available };
}
