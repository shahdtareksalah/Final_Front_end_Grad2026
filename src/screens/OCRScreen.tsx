import React, { useRef, useState, useEffect } from 'react';
import {
  ActivityIndicator,
  Alert,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
  ScrollView,
  Dimensions,
} from 'react-native';
import * as Speech from 'expo-speech';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-av';
import { colors } from '../theme/colors';

// Design System Components
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';
import { AppButton } from '../components/AppButton';

import {
  apiPostFormData,
  API_PATHS,
  createImageFormData,
  extractApiErrorMessage,
} from '../api/client';

type Props = {
  navigation: any;
  route: { params?: { autoRead?: boolean } };
};

const { width, height } = Dimensions.get('window');
const isTablet = width >= 600;
const isSmallDevice = height < 680;

export function OCRScreen({ navigation, route }: Props) {
  const cameraRef = useRef<CameraView>(null);
  const soundRef = useRef<Audio.Sound | null>(null);

  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | null>(null);
  const [cameraReady, setCameraReady] = useState(false);

  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<NodeJS.Timeout | null>(null);

  const handleScreenTap = () => {
    tapCountRef.current += 1;

    if (tapTimerRef.current) {
      clearTimeout(tapTimerRef.current);
    }

    if (tapCountRef.current === 3) {
      tapCountRef.current = 0;
      tapTimerRef.current = null;
      Speech.speak("Going back");
      if (soundRef.current) soundRef.current.unloadAsync();
      navigation.goBack();
      return;
    }

    tapTimerRef.current = setTimeout(() => {
      const finalCount = tapCountRef.current;
      tapCountRef.current = 0;
      tapTimerRef.current = null;

      if (finalCount === 1) {
        Speech.speak("Reading");
        runOCR();
      } else if (finalCount === 2) {
        if (audioBase64) {
          Speech.speak("Repeating");
          playAudio(audioBase64);
        } else {
          Speech.speak("No audio to repeat");
        }
      }
    }, 300);
  };

  useEffect(() => {
    const setupAudio = async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true,
          staysActiveInBackground: false,
          playThroughEarpieceAndroid: false,
        });
      } catch (e) {
        console.log("Error setting audio mode", e);
      }
    };

    setupAudio();

    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
      if (tapTimerRef.current) {
        clearTimeout(tapTimerRef.current);
      }
    };
  }, []);

  const playAudio = async (base64Audio: string) => {
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
      }

      const { sound } = await Audio.Sound.createAsync(
        { uri: `data:audio/mp3;base64,${base64Audio}` },
        { shouldPlay: true, volume: 1.0 }
      );
      soundRef.current = sound;
    } catch (error) {
      console.error("Audio playback error", error);
      Alert.alert('Audio Error', 'Could not play audio readout.');
    }
  };

  const runOCR = async () => {
    if (!cameraRef.current || isScanning || !cameraReady) {
      return;
    }

    if (soundRef.current) {
      await soundRef.current.stopAsync();
    }

    setIsScanning(true);
    setAudioBase64(null);

    try {
      const photo = await cameraRef.current.takePictureAsync({ quality: 0.8 });
      if (!photo?.uri) {
        throw new Error('No image was captured. Please try again.');
      }

      const formData = createImageFormData(photo.uri);
      const { response, data } = await apiPostFormData(API_PATHS.read, formData, false);

      if (!response.ok) {
        throw new Error(extractApiErrorMessage(data, response.status));
      }

      const ocrData = data?.ocr_data || {};
      const extractedText = ocrData.full_text ? String(ocrData.full_text) : '';
      const receivedAudio = ocrData.audio_base64 || null;

      const normalizedText = extractedText.trim();
      if (!normalizedText) {
        throw new Error('No text detected in the image.');
      }

      setOcrText(normalizedText);

      if (receivedAudio) {
        setAudioBase64(receivedAudio);
        if (route.params?.autoRead) {
          await playAudio(receivedAudio);
        }
      }

    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Server connection failed.';
      setOcrText('');
      setAudioBase64(null);
      Alert.alert('OCR Error', message);
    } finally {
      setIsScanning(false);
    }
  };

  const fontSizeOcr = isTablet ? 17 : isSmallDevice ? 13 : 15;
  const ocrContainerMaxHeight = isSmallDevice ? 100 : isTablet ? 240 : 140;

  if (!permission) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.centered}>
          <ActivityIndicator color={colors.primary} size="large" />
        </View>
      </SafeAreaView>
    );
  }

  if (!permission.granted) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <AppHeader title="Text Reader" onBack={() => navigation.goBack()} />
        <View style={styles.centered}>
          <DashboardCard title="Camera Permission Required" style={styles.permissionCard}>
            <View style={styles.permissionContent}>
              <View style={styles.iconBgLarge}>
                <Ionicons name="camera-outline" size={40} color={colors.primary} />
              </View>
              <Text style={styles.helpText}>
                Camera permission is required so SmartAid can read printed product labels, signs, or books aloud.
              </Text>
              <AppButton
                title="Grant Camera Access"
                onPress={requestPermission}
                icon="camera-outline"
                style={styles.permissionBtn}
              />
            </View>
          </DashboardCard>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <TouchableWithoutFeedback onPress={handleScreenTap}>
        <View style={{ flex: 1 }}>
          <AppHeader
            title="SmartAid Reader"
            onBack={() => {
              if (soundRef.current) soundRef.current.unloadAsync();
              navigation.goBack();
            }}
          />

          <View style={styles.previewContainer}>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              onCameraReady={() => setCameraReady(true)}
            />

            {/* Viewfinder Frame overlay */}
            <View style={styles.viewfinderContainer}>
              <View style={styles.viewfinderFrame}>
                <View style={[styles.corner, styles.topLeft]} />
                <View style={[styles.corner, styles.topRight]} />
                <View style={[styles.corner, styles.bottomLeft]} />
                <View style={[styles.corner, styles.bottomRight]} />
              </View>
            </View>

            {isScanning && (
              <View style={styles.scannerOverlay}>
                <ActivityIndicator size="large" color={colors.white} />
                <Text style={styles.scanningText}>Extracting text...</Text>
              </View>
            )}
          </View>

          <DashboardCard title="Extracted Text Output" style={styles.resultCard}>
            <View style={[styles.textWrapper, { maxHeight: ocrContainerMaxHeight }]}>
              <ScrollView
                nestedScrollEnabled={true}
                showsVerticalScrollIndicator={true}
                contentContainerStyle={styles.textScrollContent}
              >
                <Text style={[styles.ocrText, { fontSize: fontSizeOcr }]}>
                  {ocrText || 'Point the camera at a printed document and tap capture to read aloud.'}
                </Text>
              </ScrollView>
            </View>
          </DashboardCard>

          <View style={[styles.footer, isTablet && styles.footerTablet]}>
            <AppButton
              title="Capture & Read"
              onPress={runOCR}
              loading={isScanning}
              icon="scan-outline"
              style={isTablet ? styles.btnTablet : styles.btn}
            />
            <AppButton
              title="Repeat Aloud"
              variant="outline"
              onPress={() => audioBase64 && playAudio(audioBase64)}
              disabled={!audioBase64 || isScanning}
              icon="volume-high-outline"
              style={isTablet ? styles.btnTablet : styles.btn}
            />
          </View>
        </View>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  permissionCard: {
    width: '100%',
    maxWidth: 420,
    padding: 20,
  },
  permissionContent: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  iconBgLarge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  helpText: {
    color: colors.textSecondary,
    marginBottom: 24,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
    fontWeight: '600',
  },
  permissionBtn: {
    width: '100%',
  },
  previewContainer: {
    flex: 1.5,
    minHeight: isSmallDevice ? 160 : 260,
    marginHorizontal: 20,
    marginTop: 16,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1.5,
    borderColor: colors.border,
    position: 'relative',
  },
  viewfinderContainer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.15)',
  },
  viewfinderFrame: {
    width: '76%',
    height: '64%',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#FFFFFF',
  },
  topLeft: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
  },
  topRight: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
  },
  bottomLeft: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
  },
  bottomRight: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
  },
  scannerOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(26, 61, 99, 0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  scanningText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  resultCard: {
    marginVertical: 10,
    padding: 12,
  },
  textWrapper: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  textScrollContent: {
    paddingBottom: 8,
  },
  ocrText: {
    color: colors.textPrimary,
    lineHeight: 20,
    minHeight: 48,
    textAlign: 'left',
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: 10,
  },
  footerTablet: {
    flexDirection: 'row',
    gap: 16,
  },
  btn: {
    width: '100%',
  },
  btnTablet: {
    flex: 1,
  },
});