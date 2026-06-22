export type VoiceServiceStatus =
  | 'idle'
  | 'recording'
  | 'stopped'
  | 'transcribing'
  | 'done'
  | 'error';

export type VoiceServiceCallbacks = {
  onStateChange?: (status: VoiceServiceStatus) => void;
  onTranscriptionComplete?: (text: string) => void;
  onError?: (error: string) => void;
};

export type VoiceCommand = {
  id: string;
  phrases: string[];
  screen: string;
};
