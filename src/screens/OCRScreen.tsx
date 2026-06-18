import React, { useRef, useState, useEffect } from 'react';
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Audio } from 'expo-av'; 
import { colors } from '../theme/colors';
import { Button } from '../components/Button';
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

export function OCRScreen({ navigation, route }: Props) {
  const cameraRef = useRef<CameraView>(null);
  const soundRef = useRef<Audio.Sound | null>(null); 

  const [permission, requestPermission] = useCameraPermissions();
  const [isScanning, setIsScanning] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [audioBase64, setAudioBase64] = useState<string | null>(null); 
  const [cameraReady, setCameraReady] = useState(false);

  useEffect(() => {
    // 1. إعدادات الصوت عشان نضمن إنه يشتغل بأعلى صوت وميتأثرش بالوضع الصامت
    const setupAudio = async () => {
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          playsInSilentModeIOS: true, // مهم جداً للآيفون
          staysActiveInBackground: false,
          playThroughEarpieceAndroid: false, // عشان الصوت يطلع من السماعة الخارجية مش سماعة المكالمات
        });
        console.log("Audio mode configured successfully");
      } catch (e) {
        console.log("Error setting audio mode", e);
      }
    };
    
    setupAudio();

    return () => {
      if (soundRef.current) {
        soundRef.current.unloadAsync();
      }
    };
  }, []);

  const playAudio = async (base64Audio: string) => {
    try {
      if (soundRef.current) {
        await soundRef.current.unloadAsync();
      }
      
      console.log("Attempting to play audio... Base64 length:", base64Audio.length);
      
      const { sound } = await Audio.Sound.createAsync(
        { uri: `data:audio/mp3;base64,${base64Audio}` },
        { shouldPlay: true, volume: 1.0 } // volume 1.0 يعني أعلى صوت
      );
      soundRef.current = sound;
      console.log("Audio is playing!");
    } catch (error) {
      console.error("مشكلة في تشغيل الصوت", error);
      Alert.alert('خطأ في الصوت', 'حدثت مشكلة أثناء محاولة تشغيل الملف الصوتي.');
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

      console.log("Sending photo to backend...");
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
        throw new Error('لم يتم اكتشاف أي نص في الصورة.');
      }

      setOcrText(normalizedText);
      console.log("Text received:", normalizedText);
      
      if (receivedAudio) {
        console.log("Audio base64 received successfully from backend.");
        setAudioBase64(receivedAudio);
        
        if (route.params?.autoRead) {
          await playAudio(receivedAudio);
        }
      } else {
        console.log("No audio received from backend.");
      }
      
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'فشل الاتصال بالسيرفر.';
      setOcrText('');
      setAudioBase64(null);
      Alert.alert('OCR Error', message);
    } finally {
      setIsScanning(false);
    }
  };

  if (!permission) return (<SafeAreaView style={styles.safe}><View style={styles.centered}><ActivityIndicator color={colors.white} /></View></SafeAreaView>);

  if (!permission.granted) return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.centered}>
        <Text style={styles.helpText}>Camera permission is required.</Text>
        <Button title="Grant camera access" onPress={requestPermission} />
      </View>
    </SafeAreaView>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => {
            if (soundRef.current) soundRef.current.unloadAsync();
            navigation.goBack();
        }}>
          <Ionicons name="chevron-back" color={colors.white} size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>SmartAid Reader</Text>
      </View>

      <View style={styles.preview}>
        <CameraView ref={cameraRef} style={StyleSheet.absoluteFill} onCameraReady={() => setCameraReady(true)} />
      </View>

      <View style={styles.overlayBox}>
        <Text style={styles.overlayTitle}>Detected text</Text>
        <Text style={styles.overlayText}>{ocrText || 'Capture an image to extract text.'}</Text>
      </View>

      <View style={styles.footer}>
        <Button title="Capture & Extract" onPress={runOCR} loading={isScanning} />
        <Button
          title="Read Aloud"
          variant="outline"
          onPress={() => audioBase64 && playAudio(audioBase64)} 
          disabled={!audioBase64 || isScanning}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.primaryDark },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  helpText: { color: colors.white, marginBottom: 16, fontSize: 16, textAlign: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  backBtn: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.cardDark, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: colors.white, fontSize: 20, fontWeight: '700' },
  preview: { flex: 1, marginHorizontal: 16, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000' },
  overlayBox: { margin: 16, padding: 14, borderRadius: 12, backgroundColor: colors.cardDark },
  overlayTitle: { color: colors.white, fontWeight: '700', marginBottom: 8 },
  overlayText: { color: colors.textLight, lineHeight: 20, minHeight: 60, textAlign: 'right', writingDirection: 'rtl' },
  footer: { paddingHorizontal: 16, paddingBottom: 24, gap: 10 },
});