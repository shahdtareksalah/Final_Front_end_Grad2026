import { Audio } from 'expo-av';
import { apiPostFormData, extractApiErrorMessage } from '../../api/client';
import type { VoiceServiceStatus, VoiceServiceCallbacks } from '../../types/voice';

const STT_ENDPOINT = '/voice/speech-to-text/';

export class VoiceService {
  private recording: Audio.Recording | null = null;
  private status: VoiceServiceStatus = 'idle';
  private callbacks: VoiceServiceCallbacks;

  constructor(callbacks: VoiceServiceCallbacks = {}) {
    this.callbacks = callbacks;
  }

  private setStatus(status: VoiceServiceStatus) {
    this.status = status;
    this.callbacks.onStateChange?.(status);
  }

  async startListening(): Promise<void> {
    const { status: perm } = await Audio.requestPermissionsAsync();
    if (perm !== 'granted') {
      const msg = 'Microphone permission is required to record audio.';
      this.setStatus('error');
      this.callbacks.onError?.(msg);
      return;
    }

    await Audio.setAudioModeAsync({
      allowsRecordingIOS: true,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
    });

    const { recording } = await Audio.Recording.createAsync(
      Audio.RecordingOptionsPresets.HIGH_QUALITY
    );
    this.recording = recording;
    this.setStatus('recording');
  }

  async stopListening(): Promise<string | null> {
    if (!this.recording) return null;

    try {
      await this.recording.stopAndUnloadAsync();
      const uri = this.recording.getURI();
      this.recording = null;
      this.setStatus('stopped');
      return uri ?? null;
    } catch (err) {
      this.recording = null;
      const msg = err instanceof Error ? err.message : 'Failed to stop recording.';
      this.setStatus('error');
      this.callbacks.onError?.(msg);
      return null;
    }
  }

  async transcribe(uri: string): Promise<void> {
    this.setStatus('transcribing');

    const formData = new FormData();
    formData.append('audio', {
      uri,
      name: `audio_${Date.now()}.m4a`,
      type: 'audio/m4a',
    } as unknown as Blob);

    try {
      const { response, data } = await apiPostFormData(STT_ENDPOINT, formData, false);
      if (!response.ok) {
        throw new Error(extractApiErrorMessage(data, response.status));
      }

      const text =
        data && typeof data === 'object' && 'text' in data
          ? String((data as { text: string }).text)
          : '';

      if (!text.trim()) {
        throw new Error('Transcription returned empty text.');
      }

      this.setStatus('done');
      this.callbacks.onTranscriptionComplete?.(text);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Network request failed. Check your connection.';
      this.setStatus('error');
      this.callbacks.onError?.(msg);
    }
  }

  async cancelListening(): Promise<void> {
    if (this.recording) {
      try {
        await this.recording.stopAndUnloadAsync();
      } catch {
        /* silently clean up */
      }
      this.recording = null;
    }
    this.setStatus('idle');
  }

  getStatus(): VoiceServiceStatus {
    return this.status;
  }

  destroy(): void {
    this.cancelListening();
    this.callbacks = {};
  }
}
