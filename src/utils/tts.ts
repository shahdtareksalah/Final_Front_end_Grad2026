import * as Speech from 'expo-speech';

/**
 * A queue-protected Text-To-Speech service designed for real-time applications.
 * Prevents voice overlap by serializing multiple speech requests in a FIFO queue.
 */
class TtsService {
  private queue: Array<{ text: string; language?: string }> = [];
  private isSpeaking: boolean = false;

  /**
   * Enqueues a text string to be spoken.
   * If nothing is currently playing, starts speaking immediately.
   * @param text The text message to speak.
   * @param language Optional custom language code (e.g., 'en', 'ar'). If omitted, automatically detects.
   */
  public speak(text: string, language?: string) {
    if (!text || !text.trim()) {
      return;
    }

    const trimmedText = text.trim();
    
    // Automatically detect language if not explicitly provided
    let finalLanguage = language;
    if (!finalLanguage) {
      const isArabic = /[\u0600-\u06FF]/.test(trimmedText);
      finalLanguage = isArabic ? 'ar' : 'en';
    }

    console.log(`[TTS] Enqueuing speech: "${trimmedText}" (${finalLanguage})`);
    
    this.queue.push({ text: trimmedText, language: finalLanguage });
    this.processQueue();
  }

  /**
   * Processes the next item in the speech queue if speech is not currently active.
   */
  private async processQueue() {
    if (this.isSpeaking || this.queue.length === 0) {
      return;
    }

    this.isSpeaking = true;
    const nextSpeech = this.queue.shift();

    if (!nextSpeech) {
      this.isSpeaking = false;
      return;
    }

    const { text, language } = nextSpeech;

    try {
      console.log(`[TTS] Speaking: "${text}"`);
      await Speech.speak(text, {
        language: language,
        pitch: 1.0,
        rate: 0.9, // Slightly slower rate for smart accessibility
        onDone: () => {
          console.log('[TTS] Finished speaking sentence.');
          this.isSpeaking = false;
          // Process next queue item
          this.processQueue();
        },
        onError: (error) => {
          console.error('[TTS] Error speaking text:', error);
          this.isSpeaking = false;
          // Fallback to processing the next item
          this.processQueue();
        },
      });
    } catch (error) {
      console.error('[TTS] Unexpected exception in Speech.speak:', error);
      this.isSpeaking = false;
      this.processQueue();
    }
  }

  /**
   * Immediately stops any current speech and clears the queue.
   */
  public stop() {
    try {
      console.log('[TTS] Stopping all speech and clearing queue');
      Speech.stop();
      this.queue = [];
      this.isSpeaking = false;
    } catch (error) {
      console.error('[TTS] Error stopping speech:', error);
    }
  }

  /**
   * Returns whether the speech service is active.
   */
  public getIsSpeaking(): boolean {
    return this.isSpeaking;
  }

  /**
   * Returns the current size of the speech queue.
   */
  public getQueueLength(): number {
    return this.queue.length;
  }
}

export const ttsService = new TtsService();
