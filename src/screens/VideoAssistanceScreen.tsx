import React, { useEffect, useCallback, useState, useRef, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Pressable,
  ActivityIndicator,
  Animated,
  Modal,
  Platform,
  PermissionsAndroid,
} from 'react-native';
import * as FileSystem from 'expo-file-system';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RTCView } from 'react-native-webrtc';
import { useFocusEffect } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { colors } from '../theme/colors';
import { useLightSonification } from '../utils/lightSonification';
import {
  startWebRTCSession,
  stopWebRTCSession,
  WebRTCSession,
  AssistanceMode,
} from '../services/webrtcService';
import { AlertWebSocketClient, AlertMessage, BboxEntry } from '../services/alertWebSocket';
import { AssistantWebSocketClient } from '../services/assistantService';
import { AuthContext } from '../context/AuthContext';

import { CameraView } from 'expo-camera';
import { Audio } from 'expo-av';
import Voice, { SpeechResultsEvent, SpeechErrorEvent } from '@react-native-voice/voice';
import * as Speech from 'expo-speech';
import {
  apiPostFormData,
  API_PATHS,
  createImageFormData,
  extractApiErrorMessage,
  clearTokens,
} from '../api/client';
import { START_RECORD_B64, STOP_RECORD_B64 } from '../utils/sounds';

type Props = {
  navigation: NativeStackNavigationProp<RootStackParamList, 'CameraAssistance'>;
};

const speakText = (text: string) => {
  Speech.speak(text, { language: 'en', rate: 1.0 });
};

const playBeep = async (base64Sound: string) => {
  try {
    const { sound } = await Audio.Sound.createAsync(
      { uri: base64Sound },
      { shouldPlay: true, volume: 1.0 }
    );
    sound.setOnPlaybackStatusUpdate((status) => {
      if (status.isLoaded && status.didJustFinish) {
        sound.unloadAsync().catch(() => { });
      }
    });
  } catch (err) {
    console.warn('Failed to play beep', err);
  }
};

export function VideoAssistanceScreen({ navigation }: Props) {
  const auth = useContext(AuthContext);
  const isVisuallyImpaired = auth?.user?.role === 'visually_impaired';

  const [isAssistanceActive, setIsAssistanceActive] = useState(false);
  const [showModeSelection, setShowModeSelection] = useState(false);
  const [assistanceMode, setAssistanceMode] = useState<AssistanceMode | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [pulseAnim] = useState(new Animated.Value(1));
  const [connectionStatus, setConnectionStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [lastAlert, setLastAlert] = useState('');

  const alertFadeAnim = useRef(new Animated.Value(0)).current;
  const webrtcSessionRef = useRef<WebRTCSession | null>(null);
  const wsAlertRef = useRef<AlertWebSocketClient | null>(null);
  const isActiveRef = useRef(false);
  const isAskingRef = useRef(false);
  const isMountedRef = useRef(true);
  const isQueryActiveRef = useRef(false);

  const startAssistanceRef = useRef<(() => void) | null>(null);
  const onModeSelectedRef = useRef<((mode: AssistanceMode) => void) | null>(null);
  const showModeSelectionRef = useRef(false);
  const askRef = useRef<(() => void) | null>(null);
  const commRef = useRef<(() => void) | null>(null);
  const nearestRef = useRef<(() => void) | null>(null);
  const cardsRef = useRef<(() => void) | null>(null);
  const productsRef = useRef<(() => void) | null>(null);
  const moneyRef = useRef<(() => void) | null>(null);
  const lightRef = useRef<(() => void) | null>(null);
  const scanRef = useRef<(() => void) | null>(null);
  const logoutRef = useRef<(() => void) | null>(null);
  const isVoiceListeningRef = useRef(false);

  const liveCameraRef = useRef<CameraView>(null);
  const [liveCameraReady, setLiveCameraReady] = useState(false);

  const [isAsking, setIsAsking] = useState(false);
  const [askDescription, setAskDescription] = useState('');
  const [askAudioBase64, setAskAudioBase64] = useState<string | null>(null);
  const [askLoading, setAskLoading] = useState(false);
  const askSoundRef = useRef<Audio.Sound | null>(null);

  const [isCommunicating, setIsCommunicating] = useState(false);
  const [commDescription, setCommDescription] = useState('');
  const [commLoading, setCommLoading] = useState(false);
  const isCommunicatingRef = useRef(false);
  const [isListenRecording, setIsListenRecording] = useState(false);
  const isListenRecordingRef = useRef(false);
  const lastSpeechResultRef = useRef('');
  const listenTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const tapCountRef = useRef(0);
  const tapTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Nearest object state
  const [isNearest, setIsNearest] = useState(false);
  const isNearestRef = useRef(false);
  const [nearestDescription, setNearestDescription] = useState('');
  const [nearestLoading, setNearestLoading] = useState(false);

  // Cards state
  const [isCards, setIsCards] = useState(false);
  const isCardsRef = useRef(false);
  const [cardsDescription, setCardsDescription] = useState('');
  const [cardsLoading, setCardsLoading] = useState(false);

  // Products state
  const [isProducts, setIsProducts] = useState(false);
  const isProductsRef = useRef(false);
  const [productsDescription, setProductsDescription] = useState('');
  const [productsLoading, setProductsLoading] = useState(false);

  // Money state
  const [isMoney, setIsMoney] = useState(false);
  const isMoneyRef = useRef(false);
  const [moneyDescription, setMoneyDescription] = useState('');
  const [moneyLoading, setMoneyLoading] = useState(false);

  // Light feature (sensor + frequency sound)
  const [isLight, setIsLight] = useState(false);
  const isLightRef = useRef(false);
  const { start: lightStart, stop: lightStop, lux: lightLux, isActive: lightActive, available: lightAvailable } = useLightSonification();
  // Processing music (plays while waiting for API response)
  const processMusicRef = useRef<Audio.Sound | null>(null);

  const stopProcessMusic = useCallback(async () => {
    if (processMusicRef.current) {
      try { await processMusicRef.current.stopAsync(); await processMusicRef.current.unloadAsync(); } catch { }
      processMusicRef.current = null;
    }
  }, []);

  const processMusicUriRef = useRef<string>('');

  if (!processMusicUriRef.current) {
    const sampleRate = 22050;
    const freq = 180;
    const dur = 0.5;
    const numSamples = Math.floor(sampleRate * dur);
    const buf = new ArrayBuffer(44 + numSamples * 2);
    const v = new DataView(buf);
    const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + numSamples * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data');
    v.setUint32(40, numSamples * 2, true);
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const env = 0.15 * (1 - Math.exp(-t * 20)) * Math.exp(-t * 2);
      const s = env * (Math.sin(2 * Math.PI * freq * t) + 0.2 * Math.sin(2 * Math.PI * freq * 2.01 * t));
      v.setInt16(44 + i * 2, Math.round(s * 12000), true);
    }
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    processMusicUriRef.current = 'data:audio/wav;base64,' + btoa(bin);
  }

  const startProcessMusic = useCallback(async () => {
    await stopProcessMusic();
    try {
      const { sound } = await Audio.Sound.createAsync(
        { uri: processMusicUriRef.current },
        { shouldPlay: true, isLooping: true, volume: 0.15 }
      );
      processMusicRef.current = sound;
    } catch { }
  }, [stopProcessMusic]);

  // Voice-query assistant state
  const [isRecording, setIsRecording] = useState(false);
  const [queryStatus, setQueryStatus] = useState<string | null>(null);
  const assistantWsRef = useRef<AssistantWebSocketClient | null>(null);
  const recordingRef = useRef<Audio.Recording | null>(null);

  const [detectionBboxes, setDetectionBboxes] = useState<BboxEntry[]>([]);

  const [isVerifying, setIsVerifying] = useState(false);
  const isVerifyingRef = useRef(false);
  const verifyTextRef = useRef('');

  useEffect(() => {
    isMountedRef.current = true;
    return () => { isMountedRef.current = false; };
  }, []);

  useEffect(() => {
    (async () => {
      if (Platform.OS === 'android') {
        try {
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.CAMERA,
            { title: 'Camera Permission', message: 'SmartAid needs camera access', buttonPositive: 'OK' },
          );
          await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
            { title: 'Microphone Permission', message: 'SmartAid needs mic for voice commands', buttonPositive: 'OK' },
          );
        } catch { /* ignore */ }
      }
    })();
  }, []);

  const shouldBlock = useCallback(() => {
    return (
      isAskingRef.current ||
      isCommunicatingRef.current ||
      isNearestRef.current ||
      isCardsRef.current ||
      isProductsRef.current ||
      isMoneyRef.current ||
      isLightRef.current ||
      isListenRecordingRef.current
    );
  }, []);

  const startListenRecording = useCallback(async () => {
    if (shouldBlock()) return;
    if (isListenRecordingRef.current) return;

    Speech.stop();
    lastSpeechResultRef.current = '';
    isListenRecordingRef.current = true;
    setIsListenRecording(true);

    speakText('Listening');

    try {
      await Voice.start('en-US');
    } catch (err) {
      console.warn('Voice start failed', err);
    }

    if (listenTimeoutRef.current) {
      clearTimeout(listenTimeoutRef.current);
    }
    listenTimeoutRef.current = setTimeout(() => {
      stopListenRecording();
    }, 10000);
  }, [shouldBlock]);

  const stopListenRecording = useCallback(async () => {
    if (!isListenRecordingRef.current) return;

    if (listenTimeoutRef.current) {
      clearTimeout(listenTimeoutRef.current);
      listenTimeoutRef.current = null;
    }

    isListenRecordingRef.current = false;
    setIsListenRecording(false);

    try {
      await Voice.stop();
    } catch (err) {
      console.warn('Voice stop failed', err);
    }

    setTimeout(() => {
      const recognizedText = lastSpeechResultRef.current.trim().toLowerCase();
      console.log('[Voice Debug] Recognized Speech:', recognizedText);
      if (recognizedText) {
        if (showModeSelectionRef.current && onModeSelectedRef.current) {
          if (recognizedText.includes('detection')) {
            onModeSelectedRef.current('detection');
            return;
          }
          if (recognizedText.includes('navigation')) {
            onModeSelectedRef.current('navigation');
            return;
          }
        }
        if (recognizedText.includes('start') && startAssistanceRef.current) {
          console.log('[Voice Debug] Matched Command: start. Executing startAssistanceRef.');
          startAssistanceRef.current();
        } else if (recognizedText.includes('ask') && askRef.current) {
          console.log('[Voice Debug] Matched Command: ask. Executing askRef.');
          askRef.current();
        } else if (recognizedText.includes('who') && commRef.current) {
          console.log('[Voice Debug] Matched Command: who. Executing commRef.');
          commRef.current();
        } else if ((recognizedText.includes('near') || recognizedText.includes('closest')) && nearestRef.current) {
          console.log('[Voice Debug] Matched Command: nearest. Executing nearestRef.');
          nearestRef.current();
        } else if (recognizedText.includes('cards') && cardsRef.current) {
          console.log('[Voice Debug] Matched Command: cards. Executing cardsRef.');
          cardsRef.current();
        } else if (recognizedText.includes('product') && productsRef.current) {
          console.log('[Voice Debug] Matched Command: products. Executing productsRef.');
          productsRef.current();
        } else if (recognizedText.includes('money') && moneyRef.current) {
          console.log('[Voice Debug] Matched Command: money. Executing moneyRef.');
          moneyRef.current();
        } else if ((recognizedText.includes('light') || recognizedText.includes('traffic')) && lightRef.current) {
          console.log('[Voice Debug] Matched Command: light. Executing lightRef.');
          lightRef.current();
        } else if ((recognizedText.includes('scan') || recognizedText.includes('scanner') || recognizedText.includes('ocr')) && scanRef.current) {
          console.log('[Voice Debug] Matched Command: scan. Executing scanRef.');
          scanRef.current();
        } else if ((recognizedText.includes('log out') || recognizedText.includes('logout')) && logoutRef.current) {
          console.log('[Voice Debug] Matched Command: logout. Executing logoutRef.');
          logoutRef.current();
        } else {
          console.log('[Voice Debug] Command not recognized.');
          speakText('Command not recognized');
        }
      }
    }, 300);
  }, []);

  const stopAssistance = useCallback(() => {
    isActiveRef.current = false;
    setIsAssistanceActive(false);
    setLastAlert('');

    if (webrtcSessionRef.current) {
      stopWebRTCSession(webrtcSessionRef.current);
      webrtcSessionRef.current = null;
    }
    if (wsAlertRef.current) {
      wsAlertRef.current.disconnect();
      wsAlertRef.current = null;
    }
    if (assistantWsRef.current) {
      assistantWsRef.current.disconnect();
      assistantWsRef.current = null;
    }
    if (recordingRef.current) {
      recordingRef.current.stopAndUnloadAsync().catch(() => { });
      recordingRef.current = null;
    }
    lightStop();
    setIsRecording(false);
    setQueryStatus(null);
    isQueryActiveRef.current = false;
    setIsVerifying(false);
    isVerifyingRef.current = false;
    setDetectionBboxes([]);

    Speech.stop();
    setConnectionStatus('idle');
    setAssistanceMode(null);
    setShowModeSelection(false);
  }, [lightStop]);

  const captureWithLiveCamera = useCallback(async (quality = 0.8) => {
    if (!liveCameraRef.current) throw new Error('Camera not ready');
    const photo = await liveCameraRef.current.takePictureAsync({ quality });
    if (!photo?.uri) throw new Error('No image captured');
    return photo.uri;
  }, []);

  const handleAsk = useCallback(() => {
    if (shouldBlock()) return;
    if (askSoundRef.current) {
      askSoundRef.current.unloadAsync();
    }
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    isAskingRef.current = true;
    setIsListening(false);
    setIsAsking(true);
    setAskDescription('');
    setAskAudioBase64(null);
    speakText('Asking question');
    setTimeout(() => captureAndAsk(), 500);
  }, [shouldBlock]);

  askRef.current = handleAsk;

  const captureAndAsk = useCallback(async () => {
    if (askLoading) return;
    setAskLoading(true);
    speakText('Processing');
    startProcessMusic();

    try {
      const uri = await captureWithLiveCamera();
      const formData = createImageFormData(uri);
      const { response, data } = await apiPostFormData(API_PATHS.ask, formData, false);

      if (!response.ok) {
        throw new Error(extractApiErrorMessage(data, response.status));
      }

      const desc = data?.description || '';
      const audio = data?.audio_base64 || null;

      if (!desc) throw new Error('No description returned');

      setAskDescription(desc);
      setAskAudioBase64(audio);

      if (audio) {
        try {
          if (askSoundRef.current) {
            await askSoundRef.current.unloadAsync();
          }
          const { sound } = await Audio.Sound.createAsync(
            { uri: `data:audio/mp3;base64,${audio}` },
            { shouldPlay: true, volume: 1.0 }
          );
          askSoundRef.current = sound;
        } catch (audioErr) {
          console.error('Audio playback error', audioErr);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to connect to server.';
      setAskDescription(`Error: ${message}`);
    } finally {
      stopProcessMusic();
      setAskLoading(false);
    }
  }, [askLoading, captureWithLiveCamera, startProcessMusic, stopProcessMusic]);

  const handleCommunicate = useCallback(() => {
    if (shouldBlock()) return;
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    isCommunicatingRef.current = true;
    setIsListening(false);
    setIsCommunicating(true);
    setCommDescription('');
    speakText('Detecting people');
    setTimeout(() => captureAndCommunicate(), 500);
  }, [shouldBlock]);

  commRef.current = handleCommunicate;

  const captureAndCommunicate = useCallback(async () => {
    if (commLoading) return;
    setCommLoading(true);
    speakText('Processing');
    startProcessMusic();

    try {
      const uri = await captureWithLiveCamera();
      const formData = createImageFormData(uri);
      const { response, data } = await apiPostFormData(API_PATHS.communicate, formData, false);

      if (!response.ok) {
        throw new Error(extractApiErrorMessage(data, response.status));
      }

      const desc = data?.description || '';
      if (!desc) throw new Error('No response');

      setCommDescription(desc);
      speakText(desc);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to connect to server.';
      setCommDescription(`Error: ${message}`);
    } finally {
      stopProcessMusic();
      setCommLoading(false);
    }
  }, [commLoading, captureWithLiveCamera, startProcessMusic, stopProcessMusic]);

  const dismissCommunicate = useCallback(() => {
    isCommunicatingRef.current = false;
    setIsCommunicating(false);
    setCommDescription('');
  }, []);

  const dismissAsk = useCallback(() => {
    if (askSoundRef.current) {
      askSoundRef.current.unloadAsync();
      askSoundRef.current = null;
    }
    isAskingRef.current = false;
    setIsAsking(false);
    setAskDescription('');
    setAskAudioBase64(null);
  }, []);

  // --- Nearest ---
  const handleNearest = useCallback(() => {
    if (shouldBlock()) return;
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    setIsListening(false);
    isNearestRef.current = true;
    setIsNearest(true);
    setNearestDescription('');
    speakText('Detecting nearest object');
    setTimeout(() => captureAndNearest(), 500);
  }, [shouldBlock]);

  const captureAndNearest = useCallback(async () => {
    if (nearestLoading) return;
    setNearestLoading(true);
    speakText('Processing');
    startProcessMusic();
    try {
      const uri = await captureWithLiveCamera();
      const formData = createImageFormData(uri);
      const { response, data } = await apiPostFormData(API_PATHS.nearest, formData, false);
      if (!response.ok) throw new Error(extractApiErrorMessage(data, response.status));
      const desc = data?.description || '';
      if (!desc) throw new Error('No description returned');
      setNearestDescription(desc);
      speakText(desc);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to connect to server.';
      setNearestDescription(`Error: ${message}`);
    } finally {
      stopProcessMusic();
      setNearestLoading(false);
    }
  }, [nearestLoading, captureWithLiveCamera, startProcessMusic, stopProcessMusic]);

  const dismissNearest = useCallback(() => {
    isNearestRef.current = false;
    setIsNearest(false);
    setNearestDescription('');
  }, []);

  // --- Cards ---
  const handleCards = useCallback(() => {
    if (shouldBlock()) return;
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    setIsListening(false);
    isCardsRef.current = true;
    setIsCards(true);
    setCardsDescription('');
    speakText('Detecting cards');
    setTimeout(() => captureAndCards(), 500);
  }, [shouldBlock]);

  const captureAndCards = useCallback(async () => {
    if (cardsLoading) return;
    setCardsLoading(true);
    speakText('Processing');
    startProcessMusic();
    try {
      const uri = await captureWithLiveCamera();
      const formData = createImageFormData(uri);
      const { response, data } = await apiPostFormData(API_PATHS.cards, formData, false);
      if (!response.ok) throw new Error(extractApiErrorMessage(data, response.status));
      const desc = data?.description || '';
      if (!desc) throw new Error('No description returned');
      setCardsDescription(desc);
      speakText(desc);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to connect to server.';
      setCardsDescription(`Error: ${message}`);
    } finally {
      stopProcessMusic();
      setCardsLoading(false);
    }
  }, [cardsLoading, captureWithLiveCamera, startProcessMusic, stopProcessMusic]);

  const dismissCards = useCallback(() => {
    isCardsRef.current = false;
    setIsCards(false);
    setCardsDescription('');
  }, []);

  // --- Products ---
  const handleProducts = useCallback(() => {
    if (shouldBlock()) return;
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    setIsListening(false);
    isProductsRef.current = true;
    setIsProducts(true);
    setProductsDescription('');
    speakText('Detecting products');
    setTimeout(() => captureAndProducts(), 500);
  }, [shouldBlock]);

  const captureAndProducts = useCallback(async () => {
    if (productsLoading) return;
    setProductsLoading(true);
    speakText('Processing');
    startProcessMusic();
    try {
      const uri = await captureWithLiveCamera();
      const formData = createImageFormData(uri);
      const { response, data } = await apiPostFormData(API_PATHS.products, formData, false);
      if (!response.ok) throw new Error(extractApiErrorMessage(data, response.status));
      const desc = data?.description || '';
      if (!desc) throw new Error('No description returned');
      setProductsDescription(desc);
      speakText(desc);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to connect to server.';
      setProductsDescription(`Error: ${message}`);
    } finally {
      stopProcessMusic();
      setProductsLoading(false);
    }
  }, [productsLoading, captureWithLiveCamera, startProcessMusic, stopProcessMusic]);

  const dismissProducts = useCallback(() => {
    isProductsRef.current = false;
    setIsProducts(false);
    setProductsDescription('');
  }, []);

  // --- Money ---
  const handleMoney = useCallback(() => {
    if (shouldBlock()) return;
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    setIsListening(false);
    isMoneyRef.current = true;
    setIsMoney(true);
    setMoneyDescription('');
    speakText('Detecting money');
    setTimeout(() => captureAndMoney(), 500);
  }, [shouldBlock]);

  const captureAndMoney = useCallback(async () => {
    if (moneyLoading) return;
    setMoneyLoading(true);
    speakText('Processing');
    startProcessMusic();
    try {
      const uri = await captureWithLiveCamera();
      const formData = createImageFormData(uri);
      const { response, data } = await apiPostFormData(API_PATHS.money, formData, false);
      if (!response.ok) throw new Error(extractApiErrorMessage(data, response.status));
      const desc = data?.description || '';
      if (!desc) throw new Error('No description returned');
      setMoneyDescription(desc);
      speakText(desc);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to connect to server.';
      setMoneyDescription(`Error: ${message}`);
    } finally {
      stopProcessMusic();
      setMoneyLoading(false);
    }
  }, [moneyLoading, captureWithLiveCamera, startProcessMusic, stopProcessMusic]);

  const dismissMoney = useCallback(() => {
    isMoneyRef.current = false;
    setIsMoney(false);
    setMoneyDescription('');
  }, []);

  nearestRef.current = handleNearest;
  cardsRef.current = handleCards;
  productsRef.current = handleProducts;
  moneyRef.current = handleMoney;

  // --- Light (sensor + frequency sound) ---
  const handleLight = useCallback(() => {
    if (shouldBlock()) return;
    Voice.stop().catch(() => { });
    isVoiceListeningRef.current = false;
    setIsListening(false);
    isLightRef.current = true;
    setIsLight(true);
    if (lightAvailable === false) {
      Speech.speak('Light sensor not available on this device');
    } else {
      Speech.speak('Light monitoring started');
      lightStart();
    }
  }, [lightStart, lightAvailable, shouldBlock]);

  lightRef.current = handleLight;

  const dismissLight = useCallback(() => {
    lightStop();
    isLightRef.current = false;
    setIsLight(false);
  }, [lightStop]);

  const handleScreenTap = useCallback(() => {
    tapCountRef.current += 1;

    if (tapCountRef.current === 3) {
      if (tapTimeoutRef.current) {
        clearTimeout(tapTimeoutRef.current);
        tapTimeoutRef.current = null;
      }
      tapCountRef.current = 0;

      // Dismiss any active feature
      dismissAsk();
      dismissCommunicate();
      dismissNearest();
      dismissCards();
      dismissProducts();
      dismissMoney();
      dismissLight();
      return;
    }

    if (tapTimeoutRef.current) {
      clearTimeout(tapTimeoutRef.current);
    }

    tapTimeoutRef.current = setTimeout(() => {
      tapCountRef.current = 0;
      tapTimeoutRef.current = null;
    }, 1500);
  }, [
    dismissAsk,
    dismissCommunicate,
    dismissNearest,
    dismissCards,
    dismissProducts,
    dismissMoney,
    dismissLight,
  ]);

  const handleScan = useCallback(() => {
    stopAssistance();
    navigation.navigate('OCR');
  }, [navigation, stopAssistance]);

  const handleLogout = useCallback(async () => {
    try {
      stopAssistance();
      await clearTokens();
      await AsyncStorage.removeItem('user_profile');
      auth?.setUser(null);
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } catch (err) {
      console.warn('Logout failed', err);
    }
  }, [navigation, stopAssistance, auth]);

  scanRef.current = handleScan;
  logoutRef.current = handleLogout;

  const goBack = useCallback(() => {
    stopAssistance();
    if (isVisuallyImpaired) {
      navigation.reset({
        index: 0,
        routes: [{ name: 'Login' }],
      });
    } else {
      navigation.goBack();
    }
  }, [navigation, stopAssistance, isVisuallyImpaired]);

  useEffect(() => {
    if (isListening && !isAssistanceActive) {
      const loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.3, duration: 800, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1, duration: 800, useNativeDriver: true }),
        ]),
      );
      loop.start();
      return () => loop.stop();
    }
    pulseAnim.setValue(1);
  }, [isListening, isAssistanceActive, pulseAnim]);

  const handleAlertReceived = useCallback(
    (msg: AlertMessage | string) => {
      const isString = typeof msg === 'string';
      const text = isString ? msg : msg.message;

      if (!text.trim() || text.trim().toLowerCase() === 'clear') return;

      if (isString) {
        setLastAlert(text);
        Speech.stop();
        speakText(text);
        return;
      }

      if (msg.bboxes) {
        setDetectionBboxes(msg.bboxes);
      }

      if (isQueryActiveRef.current) return;

      setLastAlert(text);
      Speech.stop();
      speakText(text);
      alertFadeAnim.setValue(0);
      Animated.timing(alertFadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    },
    [alertFadeAnim],
  );

  const handleAnswerReceived = useCallback(
    (text: string) => {
      setLastAlert(text);
      Speech.stop();
      Speech.speak(text, {
        language: 'en',
        rate: 1.0,
        onDone: () => {
          isQueryActiveRef.current = false;
        },
        onError: () => {
          isQueryActiveRef.current = false;
        }
      });
      alertFadeAnim.setValue(0);
      Animated.timing(alertFadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    },
    [alertFadeAnim],
  );

  const onStartAssistance = useCallback(async (mode: AssistanceMode) => {
    if (isAssistanceActive || isActiveRef.current) return;
    isActiveRef.current = true;
    setIsAssistanceActive(true);
    setAssistanceMode(mode);
    setLastAlert('');
    setConnectionStatus('connecting');

    try {
      await Voice.stop();
      isVoiceListeningRef.current = false;
      setIsListening(false);
    } catch { /* ignore */ }

    const modeLabel = mode === 'detection' ? 'detection' : 'navigation';
    Speech.speak(
      `Assistant starting in ${modeLabel} mode. I am now scanning your surroundings.`,
      { language: 'en' },
    );

    try {
      const session = await startWebRTCSession(mode);
      webrtcSessionRef.current = session;
      setConnectionStatus('connected');

      const ws = new AlertWebSocketClient()
        .onAlert((msg: AlertMessage) => handleAlertReceived(msg))
        .onError((err: string) => {
          console.warn('[AlertWS] Error:', err);
          setConnectionStatus('error');
        })
        .onDisconnect(() => {
          if (isActiveRef.current) setConnectionStatus('error');
        });
      ws.connect();
      wsAlertRef.current = ws;

      const assistantWs = new AssistantWebSocketClient()
        .onAnswer(({ text }) => {
          setIsVerifying(false);
          isVerifyingRef.current = false;
          setQueryStatus(null);
          // Keep isQueryActiveRef true so we block alerts while speaking
          handleAnswerReceived(text);
        })
        .onStatus((state) => {
          setQueryStatus(state === 'transcribing' ? 'Transcribing...' : 'Thinking...');
        })
        .onVerifyRequest((req) => {
          setQueryStatus(null);
          verifyTextRef.current = req.suggested_text;
          setIsVerifying(true);
          isVerifyingRef.current = true;
          Speech.stop();
          Speech.speak(req.message, {
            language: 'en',
            onDone: () => {
              if (isActiveRef.current && isVerifyingRef.current) {
                isVoiceListeningRef.current = true;
                setIsListening(true);
                Voice.start('en-US').catch(() => {
                  isVoiceListeningRef.current = false;
                  setIsListening(false);
                });
              }
            }
          });
        })
        .onError((err) => {
          console.warn('[AssistantWS] Error:', err);
          setQueryStatus(null);
          isQueryActiveRef.current = false;
          setIsVerifying(false);
          isVerifyingRef.current = false;
        });
      assistantWs.connect();
      assistantWsRef.current = assistantWs;
    } catch (e) {
      console.error('[WebRTC] Failed to start session:', e);
      setConnectionStatus('error');
      isActiveRef.current = false;
      setIsAssistanceActive(false);
    }
  }, [isAssistanceActive, handleAlertReceived]);

  const onStartPress = useCallback(() => {
    if (isAssistanceActive || isActiveRef.current) return;
    setShowModeSelection(true);
    Speech.speak('Choose Detection Mode or Navigation Mode.', { language: 'en' });
  }, [isAssistanceActive]);

  const onModeSelected = useCallback(
    (mode: AssistanceMode) => {
      setShowModeSelection(false);
      onStartAssistance(mode);
    },
    [onStartAssistance],
  );

  startAssistanceRef.current = onStartPress;
  onModeSelectedRef.current = onModeSelected;

  useEffect(() => {
    showModeSelectionRef.current = showModeSelection;
  }, [showModeSelection]);

  const confirmTranscription = useCallback(() => {
    if (assistantWsRef.current) {
      assistantWsRef.current.sendBypassVision(verifyTextRef.current);
      setIsVerifying(false);
      isVerifyingRef.current = false;
      setQueryStatus('Thinking...');
    }
  }, []);

  const cancelTranscription = useCallback(() => {
    setIsVerifying(false);
    isVerifyingRef.current = false;
    isQueryActiveRef.current = false;
    setQueryStatus(null);
    Speech.stop();
  }, []);

  const startQuery = useCallback(async () => {
    if (isRecording || !isActiveRef.current || !assistantWsRef.current) return;
    Speech.stop(); // Interruption! Stop any currently speaking alert.
    playBeep(START_RECORD_B64);
    isQueryActiveRef.current = true;
    try {
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(
        Audio.RecordingOptionsPresets.HIGH_QUALITY,
      );
      recordingRef.current = recording;
      setIsRecording(true);
    } catch (err) {
      console.error('[Query] Recording start failed:', err);
    }
  }, [isRecording]);

  const stopQueryAndSend = useCallback(async () => {
    if (!recordingRef.current) return;
    setIsRecording(false);
    playBeep(STOP_RECORD_B64);
    const rec = recordingRef.current;
    recordingRef.current = null;

    try {
      await rec.stopAndUnloadAsync();
      await Audio.setAudioModeAsync({ allowsRecordingIOS: false, playsInSilentModeIOS: true });

      const uri = rec.getURI();
      if (!uri || !assistantWsRef.current) return;

      setQueryStatus('Sending...');
      const base64Audio = await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      });
      assistantWsRef.current.sendAudio(base64Audio, 'm4a');
    } catch (err) {
      console.error('[Query] Send failed:', err);
      setQueryStatus(null);
      isQueryActiveRef.current = false;
    }
  }, []);

  useEffect(() => {
    return () => stopAssistance();
  }, [stopAssistance]);

  useFocusEffect(
    useCallback(() => {
      let isFocused = true;

      const onSpeechResults = (e: SpeechResultsEvent) => {
        if (!isFocused) return;
        const text = (e.value || []).join(' ').trim().toLowerCase();

        if (isVerifyingRef.current) {
          if (text.includes('no') || text.includes('wrong') || text.includes('cancel')) {
            cancelTranscription();
          }
          return;
        }

        if (isListenRecordingRef.current) {
          lastSpeechResultRef.current = text;
        }
      };

      Voice.onSpeechResults = onSpeechResults;
      Voice.onSpeechPartialResults = onSpeechResults;
      Voice.onSpeechError = () => {};
      Voice.onSpeechEnd = () => {};

      return () => {
        isFocused = false;
        Voice.destroy().then(() => Voice.removeAllListeners()).catch(() => { });
      };
    }, [cancelTranscription])
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {webrtcSessionRef.current ? (
        <RTCView
          streamURL={webrtcSessionRef.current.stream.toURL()}
          style={StyleSheet.absoluteFill}
          objectFit="cover"
          mirror={false}
        />
      ) : (
        <CameraView
          ref={liveCameraRef}
          style={StyleSheet.absoluteFill}
          onCameraReady={() => setLiveCameraReady(true)}
        />
      )}

      <View style={styles.headerAbsolute}>
        <TouchableOpacity style={styles.closeButton} onPress={goBack}>
          <Ionicons name="close" size={24} color={colors.white} />
        </TouchableOpacity>
      </View>

      {isCommunicating ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            {commDescription ? (
              <SafeAreaView style={styles.askResultContainer}>
                <View style={styles.askResultBox}>
                  <Text style={styles.askResultTitle}>Who's there?</Text>
                  <Text style={styles.askResultText}>{commDescription}</Text>
                  <View style={styles.askResultButtons}>
                    <TouchableOpacity
                      style={styles.askPlayButton}
                      onPress={() => speakText(commDescription)}
                    >
                      <Ionicons name="volume-high" size={20} color={colors.white} />
                      <Text style={styles.askPlayText}>Replay</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.askExitButton}
                      onPress={dismissCommunicate}
                    >
                      <Ionicons name="exit-outline" size={20} color={colors.white} />
                      <Text style={styles.askExitText}>Exit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            ) : (
              <View style={styles.askCaptureOverlay}>
                <Text style={styles.askCaptureText}>
                  {commLoading ? 'Checking...' : 'Scanning'}
                </Text>
                {commLoading && <ActivityIndicator color={colors.white} style={{ marginTop: 12 }} />}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      ) : isAsking ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            {askDescription ? (
              <SafeAreaView style={styles.askResultContainer}>
                <View style={styles.askResultBox}>
                  <Text style={styles.askResultTitle}>Scene Description</Text>
                  <Text style={styles.askResultText}>{askDescription}</Text>
                  <View style={styles.askResultButtons}>
                    <TouchableOpacity
                      style={styles.askPlayButton}
                      onPress={async () => {
                        try {
                          if (askSoundRef.current) {
                            await askSoundRef.current.replayAsync();
                          }
                        } catch { }
                      }}
                    >
                      <Ionicons name="volume-high" size={20} color={colors.white} />
                      <Text style={styles.askPlayText}>Replay</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.askExitButton}
                      onPress={dismissAsk}
                    >
                      <Ionicons name="exit-outline" size={20} color={colors.white} />
                      <Text style={styles.askExitText}>Exit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            ) : (
              <View style={styles.askCaptureOverlay}>
                <Text style={styles.askCaptureText}>
                  {askLoading ? 'Analyzing scene...' : 'Capturing'}
                </Text>
                {askLoading && <ActivityIndicator color={colors.white} style={{ marginTop: 12 }} />}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      ) : isNearest ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            {nearestDescription ? (
              <SafeAreaView style={styles.askResultContainer}>
                <View style={styles.askResultBox}>
                  <Text style={styles.askResultTitle}>Nearest Object</Text>
                  <Text style={styles.askResultText}>{nearestDescription}</Text>
                  <View style={styles.askResultButtons}>
                    <TouchableOpacity style={styles.askPlayButton} onPress={() => speakText(nearestDescription)}>
                      <Ionicons name="volume-high" size={20} color={colors.white} />
                      <Text style={styles.askPlayText}>Replay</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.askExitButton} onPress={dismissNearest}>
                      <Ionicons name="exit-outline" size={20} color={colors.white} />
                      <Text style={styles.askExitText}>Exit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            ) : (
              <View style={styles.askCaptureOverlay}>
                <Text style={styles.askCaptureText}>{nearestLoading ? 'Locating...' : 'Scanning'}</Text>
                {nearestLoading && <ActivityIndicator color={colors.white} style={{ marginTop: 12 }} />}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      ) : isCards ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            {cardsDescription ? (
              <SafeAreaView style={styles.askResultContainer}>
                <View style={styles.askResultBox}>
                  <Text style={styles.askResultTitle}>Cards</Text>
                  <Text style={styles.askResultText}>{cardsDescription}</Text>
                  <View style={styles.askResultButtons}>
                    <TouchableOpacity style={styles.askPlayButton} onPress={() => speakText(cardsDescription)}>
                      <Ionicons name="volume-high" size={20} color={colors.white} />
                      <Text style={styles.askPlayText}>Replay</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.askExitButton} onPress={dismissCards}>
                      <Ionicons name="exit-outline" size={20} color={colors.white} />
                      <Text style={styles.askExitText}>Exit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            ) : (
              <View style={styles.askCaptureOverlay}>
                <Text style={styles.askCaptureText}>{cardsLoading ? 'Analyzing...' : 'Capturing'}</Text>
                {cardsLoading && <ActivityIndicator color={colors.white} style={{ marginTop: 12 }} />}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      ) : isProducts ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            {productsDescription ? (
              <SafeAreaView style={styles.askResultContainer}>
                <View style={styles.askResultBox}>
                  <Text style={styles.askResultTitle}>Products</Text>
                  <Text style={styles.askResultText}>{productsDescription}</Text>
                  <View style={styles.askResultButtons}>
                    <TouchableOpacity style={styles.askPlayButton} onPress={() => speakText(productsDescription)}>
                      <Ionicons name="volume-high" size={20} color={colors.white} />
                      <Text style={styles.askPlayText}>Replay</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.askExitButton} onPress={dismissProducts}>
                      <Ionicons name="exit-outline" size={20} color={colors.white} />
                      <Text style={styles.askExitText}>Exit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            ) : (
              <View style={styles.askCaptureOverlay}>
                <Text style={styles.askCaptureText}>{productsLoading ? 'Analyzing...' : 'Capturing'}</Text>
                {productsLoading && <ActivityIndicator color={colors.white} style={{ marginTop: 12 }} />}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      ) : isMoney ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            {moneyDescription ? (
              <SafeAreaView style={styles.askResultContainer}>
                <View style={styles.askResultBox}>
                  <Text style={styles.askResultTitle}>Money</Text>
                  <Text style={styles.askResultText}>{moneyDescription}</Text>
                  <View style={styles.askResultButtons}>
                    <TouchableOpacity style={styles.askPlayButton} onPress={() => speakText(moneyDescription)}>
                      <Ionicons name="volume-high" size={20} color={colors.white} />
                      <Text style={styles.askPlayText}>Replay</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.askExitButton} onPress={dismissMoney}>
                      <Ionicons name="exit-outline" size={20} color={colors.white} />
                      <Text style={styles.askExitText}>Exit</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </SafeAreaView>
            ) : (
              <View style={styles.askCaptureOverlay}>
                <Text style={styles.askCaptureText}>{moneyLoading ? 'Analyzing...' : 'Capturing'}</Text>
                {moneyLoading && <ActivityIndicator color={colors.white} style={{ marginTop: 12 }} />}
              </View>
            )}
          </View>
        </TouchableWithoutFeedback>
      ) : isLight ? (
        <TouchableWithoutFeedback onPress={handleScreenTap}>
          <View style={StyleSheet.absoluteFill}>
            <SafeAreaView style={styles.askResultContainer}>
              <View style={styles.askResultBox}>
                {lightAvailable === false ? (
                  <>
                    <Ionicons name="alert-circle-outline" size={40} color="#FF6B6B" style={{ marginBottom: 8 }} />
                    <Text style={styles.askResultTitle}>Light Sensor</Text>
                    <Text style={styles.askResultText}>Light sensor not available on this device</Text>
                  </>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 8 }}>
                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: '#4CD964' }} />
                      <Text style={styles.askResultTitle}>Light Monitor</Text>
                    </View>
                    <Text style={styles.lightLuxText}>{lightLux.toFixed(0)} lux</Text>
                    <View style={styles.lightBarContainer}>
                      <View
                        style={[
                          styles.lightBarFill,
                          {
                            width: `${Math.min(lightLux / 100, 1) * 100}%`,
                            backgroundColor:
                              lightLux < 10 ? '#FF3B30' :
                                lightLux < 100 ? '#FFCC00' : '#4CD964',
                          },
                        ]}
                      />
                    </View>
                    <Text style={styles.askResultText}>
                      {lightLux < 10 ? 'Very dark' :
                        lightLux < 50 ? 'Dark' :
                          lightLux < 200 ? 'Indoor light' :
                            lightLux < 1000 ? 'Bright' :
                              lightLux < 5000 ? 'Very bright' : 'Direct sunlight'}
                    </Text>
                  </>
                )}
                <View style={styles.askResultButtons}>
                  <TouchableOpacity style={styles.askExitButton} onPress={dismissLight}>
                    <Ionicons name="exit-outline" size={20} color={colors.white} />
                    <Text style={styles.askExitText}>Stop Light</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </SafeAreaView>
          </View>
        </TouchableWithoutFeedback>
      ) : isAssistanceActive ? (
        <View pointerEvents="box-none" style={styles.aiOverlay}>
          {/* <View style={[styles.aiBox, { top: '20%', left: '12%' }]} />
          <View style={[styles.aiBox, { top: '45%', left: '28%', width: 140 }]} />
          <Text style={styles.aiLabel}>AI assist overlay active</Text> */}

          <View style={styles.statusBadge}>
            <View
              style={[
                styles.statusDot,
                {
                  backgroundColor:
                    connectionStatus === 'connected'
                      ? '#4CD964'
                      : connectionStatus === 'connecting'
                        ? '#FFCC00'
                        : connectionStatus === 'error'
                          ? '#FF3B30'
                          : '#8E8E93',
                },
              ]}
            />
            <Text style={styles.statusText}>
              {connectionStatus === 'connected'
                ? assistanceMode === 'navigation'
                  ? 'Navigation'
                  : assistanceMode === 'detection'
                    ? 'Detection'
                    : 'Streaming'
                : connectionStatus === 'connecting'
                  ? 'Connecting...'
                  : connectionStatus === 'error'
                    ? 'Connection Error'
                    : 'Idle'}
            </Text>
          </View>

          {/* Detection bounding boxes */}
          {detectionBboxes.map((entry, idx) => {
            const [x1, y1, x2, y2] = entry.bbox;
            const leftPct = (x1 / 640) * 100;
            const topPct = (y1 / 480) * 100;
            const widthPct = ((x2 - x1) / 640) * 100;
            const heightPct = ((y2 - y1) / 480) * 100;
            return (
              <View
                key={idx}
                style={[
                  styles.detectionBox,
                  {
                    left: `${leftPct}%`,
                    top: `${topPct}%`,
                    width: `${widthPct}%`,
                    height: `${heightPct}%`,
                  },
                ]}
              >
                <Text style={styles.detectionLabel}>
                  {entry.label} {Math.round(entry.confidence * 100)}%
                </Text>
              </View>
            );
          })}

          {/* Alert / query-status banner */}
          {queryStatus ? (
            <View style={styles.queryStatusBanner}>
              <ActivityIndicator color="#00E5FF" size="small" />
              <Text style={styles.queryStatusText}>{queryStatus}</Text>
            </View>
          ) : lastAlert !== '' ? (
            <Animated.View style={[styles.alertBanner, { opacity: alertFadeAnim }]}>
              <Text style={styles.alertText}>{lastAlert}</Text>
            </Animated.View>
          ) : null}

          {isVerifying ? (
            <TouchableOpacity
              style={[StyleSheet.absoluteFill, styles.accessibleOverlay, { zIndex: 999 }]}
              onPress={confirmTranscription}
              accessibilityLabel="Tap to confirm, or say no to cancel"
            >
              <Text style={styles.verifyBtnText}>
                Tap anywhere to confirm
              </Text>
              <Text style={[styles.verifyBtnText, { fontSize: 16, marginTop: 10 }]}>
                Or say "No" to cancel
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.activeControlsRow}>
              <TouchableOpacity
                style={styles.stopButton}
                onPress={stopAssistance}
                activeOpacity={0.8}
              >
                <Text style={styles.stopButtonText}>STOP</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.queryButton, isRecording && styles.queryButtonRecording]}
                onPressIn={startQuery}
                onPressOut={stopQueryAndSend}
                activeOpacity={0.8}
                accessibilityLabel="Hold to ask a question"
              >
                <Ionicons
                  name={isRecording ? 'mic' : 'mic-outline'}
                  size={28}
                  color={colors.white}
                />
                <Text style={styles.queryButtonText}>
                  {isRecording ? 'REC...' : 'QUERY'}
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        <View style={styles.bottomOverlay}>
          {isListenRecording && (
            <View style={styles.listeningOverlayContainer}>
              <Animated.View style={[styles.listeningPulseRing, { transform: [{ scale: pulseAnim }] }]} />
              <View style={styles.listeningCard}>
                <Ionicons name="mic" size={40} color="#FF3B30" />
                <Text style={styles.listeningOverlayTitle}>Listening</Text>
                <Text style={styles.listeningOverlaySubtitle}>Speak your command</Text>
              </View>
            </View>
          )}

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.startButton}
              onPress={onStartPress}
              accessibilityLabel="Start Assistance"
              accessibilityHint="Choose detection or navigation mode to start the AI camera"
              activeOpacity={0.8}
            >
              <Text style={styles.startButtonText}>START</Text>
            </TouchableOpacity>
            <Pressable
              style={({ pressed }) => [
                styles.listenButton,
                (pressed || isListenRecording) && styles.listenButtonActive
              ]}
              onPressIn={startListenRecording}
              onPressOut={stopListenRecording}
              accessibilityLabel="Voice Control"
              accessibilityHint="Hold to speak voice commands"
            >
              <Ionicons name="mic" size={24} color={isListenRecording ? colors.white : '#FF3B30'} />
              <Text style={[styles.listenButtonText, { color: isListenRecording ? colors.white : '#FF3B30' }]}>LISTEN</Text>
            </Pressable>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity
              style={styles.askButton}
              onPress={handleAsk}
              activeOpacity={0.8}
            >
              <Ionicons name="help-circle-outline" size={22} color={colors.white} />
              <Text style={styles.askButtonText}>ASK</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.commButton}
              onPress={handleCommunicate}
              activeOpacity={0.8}
            >
              <Ionicons name="people-outline" size={22} color={colors.white} />
              <Text style={styles.commButtonText}>WHO</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.nearestButton}
              onPress={handleNearest}
              activeOpacity={0.8}
            >
              <Ionicons name="locate-outline" size={22} color={colors.white} />
              <Text style={styles.nearestButtonText}>NEAREST</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.lightButton}
              onPress={handleLight}
              activeOpacity={0.8}
            >
              <Ionicons name="sunny-outline" size={22} color={colors.white} />
              <Text style={styles.lightButtonText}>LIGHT</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.buttonRow}>
            <TouchableOpacity style={styles.cardsButton} onPress={handleCards} activeOpacity={0.8}>
              <Ionicons name="wallet-outline" size={22} color={colors.white} />
              <Text style={styles.cardsButtonText}>CARDS</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.productsButton} onPress={handleProducts} activeOpacity={0.8}>
              <Ionicons name="cube-outline" size={22} color={colors.white} />
              <Text style={styles.productsButtonText}>PRODUCTS</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.moneyButton} onPress={handleMoney} activeOpacity={0.8}>
              <Ionicons name="cash-outline" size={22} color={colors.white} />
              <Text style={styles.moneyButtonText}>MONEY</Text>
            </TouchableOpacity>
          </View>
          {isVisuallyImpaired && (
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={styles.scanButton}
                onPress={handleScan}
                activeOpacity={0.8}
                accessibilityLabel="Scan Text"
                accessibilityRole="button"
              >
                <Ionicons name="scan-outline" size={22} color={colors.white} />
                <Text style={styles.scanButtonText}>SCAN</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.logOutButton}
                onPress={handleLogout}
                activeOpacity={0.8}
                accessibilityLabel="Log Out"
                accessibilityRole="button"
              >
                <Ionicons name="log-out-outline" size={22} color={colors.white} />
                <Text style={styles.logOutButtonText}>LOG OUT</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <Modal
        visible={showModeSelection}
        transparent
        animationType="fade"
        onRequestClose={() => setShowModeSelection(false)}
      >
        <View style={styles.modeModalBackdrop}>
          <View style={styles.modeModalCard} accessibilityViewIsModal>
            <Text style={styles.modeModalTitle} accessibilityRole="header">
              Select Mode
            </Text>
            <Text style={styles.modeModalSubtitle}>
              Choose how the assistant should help you
            </Text>

            <TouchableOpacity
              style={styles.modeOptionButton}
              onPress={() => onModeSelected('detection')}
              accessibilityRole="button"
              accessibilityLabel="Detection Mode"
              accessibilityHint="Starts object detection and alerts"
              activeOpacity={0.85}
            >
              <Ionicons name="scan-outline" size={28} color={colors.white} />
              <Text style={styles.modeOptionText}>Detection Mode</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.modeOptionButton, styles.modeOptionButtonAlt]}
              onPress={() => onModeSelected('navigation')}
              accessibilityRole="button"
              accessibilityLabel="Navigation Mode"
              accessibilityHint="Starts navigation assistance"
              activeOpacity={0.85}
            >
              <Ionicons name="navigate-outline" size={28} color={colors.white} />
              <Text style={styles.modeOptionText}>Navigation Mode</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.modeCancelButton}
              onPress={() => setShowModeSelection(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel mode selection"
              activeOpacity={0.8}
            >
              <Text style={styles.modeCancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerAbsolute: { position: 'absolute', top: 50, right: 20, zIndex: 10 },
  closeButton: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: 'rgba(10, 25, 49, 0.65)',
    alignItems: 'center', justifyContent: 'center',
  },
  cameraPlaceholder: { flex: 1, backgroundColor: '#000' },
  aiOverlay: { ...StyleSheet.absoluteFillObject, justifyContent: 'flex-end', padding: 16, zIndex: 5 },
  // aiBox: { position: 'absolute', width: 120, height: 60, borderWidth: 2, borderColor: colors.primary, borderRadius: 8 },
  // aiLabel: {
  //   position: 'absolute', top: 105, left: 20, alignSelf: 'flex-start',
  //   paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8,
  //   backgroundColor: 'rgba(10, 25, 49, 0.8)', color: colors.white, fontWeight: '600',
  // },
  bottomOverlay: {
    position: 'absolute', bottom: 40, left: 0, right: 0, alignItems: 'center', zIndex: 10,
    backgroundColor: 'rgba(246, 250, 253, 0.85)',
    paddingVertical: 16,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  listeningIndicator: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(10, 25, 49, 0.8)', paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: 20, marginBottom: 16,
  },
  listeningText: { color: '#FFF', marginLeft: 8, fontSize: 14, fontWeight: '500' },
  buttonRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginBottom: 12,
  },
  startButton: {
    width: 90, height: 90, borderRadius: 45, backgroundColor: colors.primary,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15,
    shadowRadius: 6, elevation: 6, borderWidth: 4, borderColor: 'rgba(255,255,255,0.4)',
  },
  startButtonText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  modeModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 25, 49, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  modeModalCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.background,
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeModalTitle: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 8,
  },
  modeModalSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 24,
  },
  modeOptionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    borderRadius: 14,
    paddingVertical: 18,
    paddingHorizontal: 20,
    marginBottom: 12,
  },
  modeOptionButtonAlt: {
    backgroundColor: '#1A3D63',
  },
  modeOptionText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
  },
  modeCancelButton: {
    alignItems: 'center',
    paddingVertical: 12,
    marginTop: 4,
  },
  modeCancelText: {
    color: colors.textSecondary,
    fontSize: 16,
    fontWeight: '600',
  },
  askButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(10, 25, 49, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  askButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  commButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(26, 61, 99, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  commButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  nearestButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(74, 127, 167, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  nearestButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  cardsButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(10, 25, 49, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  cardsButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  productsButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(26, 61, 99, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  productsButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  moneyButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(74, 127, 167, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  moneyButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  lightButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: 'rgba(179, 207, 229, 0.85)',
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  lightButtonText: { color: colors.primary, fontSize: 11, fontWeight: 'bold' },
  activeControlsRow: {
    position: 'absolute',
    bottom: 50,
    left: 20,
    right: 20,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  stopButton: {
    paddingHorizontal: 28,
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: colors.emergency,
    minWidth: 95,
    alignItems: 'center',
  },
  stopButtonText: { color: '#FFF', fontSize: 16, fontWeight: 'bold' },
  queryButton: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderRadius: 24,
    backgroundColor: colors.primary,
    minWidth: 95,
  },
  queryButtonRecording: {
    backgroundColor: colors.emergency,
  },
  queryButtonText: { color: '#FFF', fontSize: 12, fontWeight: 'bold' },
  queryStatusBanner: {
    position: 'absolute',
    bottom: 155,
    left: 20,
    right: 20,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(10, 25, 49, 0.95)',
    borderLeftWidth: 4,
    borderLeftColor: colors.info,
    borderRadius: 8,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  queryStatusText: { color: '#FFF', fontSize: 16, fontWeight: '600' },
  lightLuxText: {
    color: colors.textPrimary, fontSize: 48, fontWeight: 'bold', textAlign: 'center',
    marginVertical: 20,
  },
  lightBarContainer: {
    height: 20, backgroundColor: 'rgba(10,25,49,0.15)', borderRadius: 10,
    marginHorizontal: 16, marginBottom: 16, overflow: 'hidden',
  },
  lightBarFill: {
    height: '100%', borderRadius: 10,
  },
  askCaptureOverlay: {
    ...StyleSheet.absoluteFillObject, justifyContent: 'center', alignItems: 'center',
  },
  accessibleOverlay: {
    position: 'absolute', top: 120, bottom: 40, left: 16, right: 16,
    backgroundColor: 'rgba(10,25,49,0.92)',
    justifyContent: 'space-around',
    padding: 20,
    borderRadius: 24,
    zIndex: 100,
  },
  confirmButton: {
    backgroundColor: colors.success, flex: 1, margin: 10,
    justifyContent: 'center', alignItems: 'center', borderRadius: 16,
  },
  cancelButton: {
    backgroundColor: colors.emergency, flex: 1, margin: 10,
    justifyContent: 'center', alignItems: 'center', borderRadius: 16,
  },
  verifyBtnText: {
    color: '#FFF', fontSize: 24, fontWeight: 'bold', textAlign: 'center',
  },
  detectionBox: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: colors.info,
    borderRadius: 4,
    zIndex: 15,
  },
  detectionLabel: {
    position: 'absolute',
    bottom: -18,
    left: 0,
    backgroundColor: colors.info,
    color: '#FFF',
    fontSize: 10,
    fontWeight: 'bold',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 2,
  },
  askCaptureText: { color: '#FFF', fontSize: 18, fontWeight: '600', backgroundColor: 'rgba(0,0,0,0.5)', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 12 },
  askResultContainer: { flex: 1, justifyContent: 'center', backgroundColor: colors.background },
  askResultBox: { margin: 20, padding: 20, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.border },
  askResultTitle: { color: colors.textPrimary, fontSize: 20, fontWeight: '700', marginBottom: 12 },
  askResultText: { color: colors.textSecondary, fontSize: 16, lineHeight: 24, marginBottom: 20 },
  askResultButtons: {
    flexDirection: 'row', gap: 12,
  },
  askPlayButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 12, backgroundColor: colors.primary,
  },
  askPlayText: { color: colors.white, fontSize: 16, fontWeight: '600' },
  askExitButton: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 14, borderRadius: 12, backgroundColor: colors.border,
  },
  askExitText: { color: colors.textPrimary, fontSize: 16, fontWeight: '600' },
  statusBadge: {
    position: 'absolute', top: 50, left: 20, flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(10,25,49,0.7)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
  },
  statusDot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  statusText: { color: '#FFF', fontSize: 12, fontWeight: '600' },
  alertBanner: {
    position: 'absolute', bottom: 40, left: 20, right: 20,
    backgroundColor: 'rgba(10, 25, 49, 0.95)', borderLeftWidth: 4, borderLeftColor: colors.info,
    borderRadius: 8, paddingHorizontal: 16, paddingVertical: 12,
  },
  alertText: { color: '#FFF', fontSize: 18, fontWeight: 'bold' },
  scanButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: colors.primary,
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  scanButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  logOutButton: {
    width: 70, height: 70, borderRadius: 35,
    flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3,
    backgroundColor: colors.emergency,
    borderWidth: 1.5, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1,
    shadowRadius: 3, elevation: 3,
  },
  logOutButtonText: { color: '#FFF', fontSize: 11, fontWeight: 'bold' },
  listenButton: {
    width: 90, height: 90, borderRadius: 45,
    backgroundColor: 'rgba(255, 59, 48, 0.1)',
    borderWidth: 2, borderColor: '#FF3B30',
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15,
    shadowRadius: 6, elevation: 6,
  },
  listenButtonActive: {
    backgroundColor: '#FF3B30',
  },
  listenButtonText: {
    fontSize: 14, fontWeight: 'bold', marginTop: 2,
  },
  listeningOverlayContainer: {
    position: 'absolute',
    top: -300,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(10, 25, 49, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 9999,
  },
  listeningPulseRing: {
    position: 'absolute',
    width: 140, height: 140, borderRadius: 70,
    borderWidth: 4, borderColor: '#FF3B30',
    backgroundColor: 'rgba(255, 59, 48, 0.25)',
  },
  listeningCard: {
    width: 220, height: 220, borderRadius: 110,
    backgroundColor: colors.white,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 12,
  },
  listeningOverlayTitle: {
    color: colors.textPrimary,
    fontSize: 24,
    fontWeight: 'bold',
    marginTop: 12,
  },
  listeningOverlaySubtitle: {
    color: colors.textSecondary,
    fontSize: 14,
    marginTop: 4,
  },
});

