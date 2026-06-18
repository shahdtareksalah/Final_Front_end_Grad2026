import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  FlatList,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { Button } from '../components/Button';
import { useVoice } from '../hooks/useVoice';
import { useRealTimeAlerts, AlertLogItem } from '../context/RealTimeAlertsContext';
import { ttsService } from '../utils/tts';
import { apiPost } from '../api/client';

export function RealTimeAIScreen({ navigation }: any) {
  const { alerts, status, clearAlerts, simulateAlert, reconnect } = useRealTimeAlerts();
  const {
    isListening,
    voiceState,
    recognizedText,
    error: voiceError,
    startListening,
    stopListening,
    clearState: clearVoiceState,
  } = useVoice();

  // Local state for TTS testing
  const [customText, setCustomText] = useState('');
  const [isSendingCommand, setIsSendingCommand] = useState(false);
  const [commandResponse, setCommandResponse] = useState('');

  // Auto-send recognized text to backend API when voice recording stops
  const prevIsListening = useRef(isListening);

  useEffect(() => {
    // If we just finished listening and have recognized text, send it!
    if (prevIsListening.current && !isListening && recognizedText.trim()) {
      handleSendVoiceCommand(recognizedText.trim());
    }
    prevIsListening.current = isListening;
  }, [isListening, recognizedText]);

  /**
   * Post recognized text voice command to the backend API.
   */
  const handleSendVoiceCommand = async (text: string) => {
    if (!text.trim()) return;
    
    setIsSendingCommand(true);
    setCommandResponse('');
    console.log('[RealTimeAIScreen] Sending voice command to API:', text);

    try {
      // POST the recognized voice transcript to /ai/command/ endpoint
      const { response, data } = await apiPost('/ai/command/', { text }, false);
      
      if (response.ok) {
        console.log('[RealTimeAIScreen] Command POST successful:', data);
        const serverMsg =
          data && typeof data === 'object' && 'message' in data
            ? String(data.message)
            : 'Command received successfully!';
        
        setCommandResponse(serverMsg);
        // Automatically speak back the backend reply
        ttsService.speak(serverMsg);
      } else {
        console.warn(`[RealTimeAIScreen] API error status: ${response.status}`);
        setCommandResponse(`Error: Server responded with code ${response.status}`);
      }
    } catch (err) {
      console.error('[RealTimeAIScreen] Failed to post voice text:', err);
      // Fallback response for offline demonstration
      const demoResponse = `Processed command: "${text}" (Demo mode)`;
      setCommandResponse(demoResponse);
      ttsService.speak(demoResponse);
    } finally {
      setIsSendingCommand(false);
    }
  };

  /**
   * Speak input custom text and test queue protection
   */
  const handleCustomSpeak = () => {
    if (customText.trim()) {
      ttsService.speak(customText.trim());
      setCustomText('');
    }
  };

  /**
   * Test speech queuing with rapid inputs
   */
  const handleTriggerQueueTest = () => {
    ttsService.speak('First alert: Car approaching from your right.');
    ttsService.speak('Second alert: Incoming call from doctor.');
    ttsService.speak('Third alert: Safe zone limits exceeded.');
  };

  /**
   * Toggle listening state
   */
  const handleToggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      clearVoiceState();
      setCommandResponse('');
      startListening('en-US'); // Set locale to English
    }
  };

  // Render a single alert history log card
  const renderAlertItem = ({ item }: { item: AlertLogItem }) => {
    const isCritical = item.type === 'critical' || item.message.toLowerCase().includes('car') || item.message.toLowerCase().includes('approaching') || item.message.toLowerCase().includes('danger');
    const badgeColor = isCritical ? colors.error : colors.info;

    return (
      <View style={styles.alertCard}>
        <View style={styles.alertCardHeader}>
          <View style={[styles.alertDot, { backgroundColor: badgeColor }]} />
          <Text style={[styles.alertTypeText, { color: badgeColor }]}>
            {item.type ? item.type.toUpperCase() : 'ALERT'}
          </Text>
          <Text style={styles.alertTime}>
            {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </Text>
        </View>
        <Text style={styles.alertMessage}>{item.message}</Text>
      </View>
    );
  };

  // Determine connection status configurations
  const statusConfig = {
    connected: { label: 'CONNECTED', color: colors.success, icon: 'checkmark-circle' },
    connecting: { label: 'CONNECTING...', color: colors.warning, icon: 'sync' },
    disconnected: { label: 'OFFLINE', color: colors.error, icon: 'close-circle' },
  }[status];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Header Area */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" color={colors.white} size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Real-Time AI Assistant</Text>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {/* Connection Status Section */}
        <View style={styles.card}>
          <View style={styles.statusRow}>
            <Text style={styles.cardLabel}>WebSocket Server Link</Text>
            <View style={[styles.statusBadge, { backgroundColor: statusConfig.color + '20' }]}>
              {status === 'connecting' ? (
                <ActivityIndicator size="small" color={statusConfig.color} style={{ marginRight: 6 }} />
              ) : (
                <Ionicons name={statusConfig.icon as any} size={16} color={statusConfig.color} style={{ marginRight: 6 }} />
              )}
              <Text style={[styles.statusBadgeText, { color: statusConfig.color }]}>{statusConfig.label}</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            SmartAid maintains a persistent background socket link with the AI backend to stream critical safety logs.
          </Text>
          {status === 'disconnected' && (
            <Button title="Reconnect Now" variant="outline" onPress={reconnect} style={styles.reconnectBtn} />
          )}
        </View>

        {/* Voice Command Section */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Speech Recognition</Text>
          <Text style={styles.cardDesc}>
            Hold or tap the mic button to speak a command. The app will convert speech to text and submit it to the server.
          </Text>

          {/* Voice Command Control Console */}
          <View style={styles.voiceConsole}>
            <TouchableOpacity
              style={[
                styles.micButton,
                isListening ? styles.micButtonActive : { backgroundColor: colors.primary },
              ]}
              onPress={handleToggleListening}
              activeOpacity={0.8}
            >
              {isListening ? (
                <Ionicons name="mic" size={42} color={colors.white} />
              ) : (
                <Ionicons name="mic-outline" size={42} color={colors.white} />
              )}
            </TouchableOpacity>

            <Text style={[styles.listeningStateText, isListening && { color: colors.error }]}>
              {isListening ? 'LISTENING LIVE...' : voiceState === 'recognizing' ? 'TRANSCRIBING...' : 'Tap Mic to Start'}
            </Text>
          </View>

          {/* Live Transcript Display */}
          {!!recognizedText && (
            <View style={styles.transcriptBox}>
              <Text style={styles.transcriptLabel}>Transcript Output:</Text>
              <Text style={styles.transcriptText}>{recognizedText}</Text>
            </View>
          )}

          {/* Voice Error Display */}
          {!!voiceError && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
              <Text style={styles.errorText}>{voiceError}</Text>
            </View>
          )}

          {/* API Response Display */}
          {isSendingCommand && (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={colors.primary} size="small" />
              <Text style={styles.loadingText}>Submitting command to server...</Text>
            </View>
          )}

          {!!commandResponse && (
            <View style={styles.responseBox}>
              <Text style={styles.responseLabel}>AI Response:</Text>
              <Text style={styles.responseText}>{commandResponse}</Text>
            </View>
          )}
        </View>

        {/* Text-To-Speech Sandbox */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Text-To-Speech (TTS) Sandbox</Text>
          <Text style={styles.cardDesc}>
            Verify Text-To-Speech capabilities and test queue overlap protection (which plays multiple commands sequentially).
          </Text>

          <View style={styles.ttsInputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="Type custom message to narrate..."
              placeholderTextColor={colors.textSecondary}
              value={customText}
              onChangeText={setCustomText}
            />
            <TouchableOpacity style={styles.sendIconBtn} onPress={handleCustomSpeak}>
              <Ionicons name="volume-high" size={24} color={colors.white} />
            </TouchableOpacity>
          </View>

          <View style={styles.ttsActionsRow}>
            <Button
              title="Test Overlap Queue"
              variant="outline"
              onPress={handleTriggerQueueTest}
              style={{ flex: 1 }}
            />
            <Button
              title="Mute Audio"
              variant="danger"
              onPress={() => ttsService.stop()}
              style={{ flex: 1 }}
            />
          </View>
        </View>

        {/* WebSocket Alerts Simulation Section */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Simulate Incoming Socket Alerts</Text>
          <Text style={styles.cardDesc}>
            Since the backend websocket might be offline during offline testing, dispatch local alerts that run the exact same alert pipeline.
          </Text>

          <View style={styles.simulationGrid}>
            <TouchableOpacity
              style={[styles.simButton, { borderColor: colors.error }]}
              onPress={() => simulateAlert('Danger! Car approaching rapidly from your left side.')}
            >
              <Ionicons name="car-outline" size={20} color={colors.error} />
              <Text style={[styles.simButtonText, { color: colors.error }]}>Approaching Car</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.simButton, { borderColor: colors.warning }]}
              onPress={() => simulateAlert('Alert: Safe zone boundary breached. Dependent exited school area.')}
            >
              <Ionicons name="exit-outline" size={20} color={colors.warning} />
              <Text style={[styles.simButtonText, { color: colors.warning }]}>Safezone Breach</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Active WebSocket Alert Feed */}
        <View style={[styles.card, { flex: 1, marginBottom: 0 }]}>
          <View style={styles.alertFeedHeader}>
            <Text style={styles.cardTitle}>Real-Time Alert Stream</Text>
            {alerts.length > 0 && (
              <TouchableOpacity onPress={clearAlerts}>
                <Text style={styles.clearBtnText}>Clear Logs</Text>
              </TouchableOpacity>
            )}
          </View>

          {alerts.length === 0 ? (
            <View style={styles.emptyFeed}>
              <Ionicons name="radio-outline" size={48} color={colors.textLight} />
              <Text style={styles.emptyFeedText}>No real-time alerts received yet.</Text>
              <Text style={styles.emptyFeedSubtext}>Simulate alerts above to test.</Text>
            </View>
          ) : (
            <FlatList
              data={alerts}
              renderItem={renderAlertItem}
              keyExtractor={(item) => item.id}
              scrollEnabled={false} // Nesting inside ScrollView
              style={styles.alertList}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.backgroundDark },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.cardDark,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.cardDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: colors.white, fontSize: 20, fontWeight: '700' },
  container: { flex: 1 },
  scrollContent: { padding: 16, gap: 16, paddingBottom: 40 },
  card: {
    backgroundColor: colors.cardDark,
    borderRadius: 16,
    padding: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: colors.white,
    marginBottom: 6,
  },
  cardLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: colors.white,
  },
  cardDesc: {
    fontSize: 14,
    color: colors.textLight,
    lineHeight: 20,
    marginBottom: 12,
  },
  statusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusBadgeText: {
    fontSize: 12,
    fontWeight: 'bold',
  },
  reconnectBtn: {
    marginTop: 8,
    paddingVertical: 10,
  },
  voiceConsole: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 12,
  },
  micButton: {
    width: 90,
    height: 90,
    borderRadius: 45,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  micButtonActive: {
    backgroundColor: colors.error,
    transform: [{ scale: 1.05 }],
  },
  listeningStateText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: colors.textLight,
  },
  transcriptBox: {
    backgroundColor: '#0F1824',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  transcriptLabel: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
    marginBottom: 4,
  },
  transcriptText: {
    fontSize: 16,
    color: colors.white,
    lineHeight: 22,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EF444420',
    padding: 10,
    borderRadius: 10,
    marginTop: 8,
  },
  errorText: {
    fontSize: 13,
    color: colors.error,
    flex: 1,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 13,
    color: colors.textLight,
  },
  responseBox: {
    backgroundColor: '#1E2D4A',
    borderColor: '#3B82F640',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginTop: 12,
  },
  responseLabel: {
    fontSize: 12,
    color: colors.info,
    fontWeight: '600',
    marginBottom: 4,
  },
  responseText: {
    fontSize: 16,
    color: colors.white,
    lineHeight: 22,
    fontWeight: '500',
  },
  ttsInputContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  textInput: {
    flex: 1,
    height: 48,
    backgroundColor: '#0F1824',
    color: colors.white,
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  sendIconBtn: {
    width: 48,
    height: 48,
    borderRadius: 10,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ttsActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  simulationGrid: {
    flexDirection: 'row',
    gap: 12,
  },
  simButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderWidth: 1,
    borderRadius: 10,
  },
  simButtonText: {
    fontSize: 14,
    fontWeight: '600',
  },
  alertFeedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  clearBtnText: {
    color: colors.textLight,
    fontSize: 13,
    fontWeight: '500',
  },
  emptyFeed: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 8,
  },
  emptyFeedText: {
    fontSize: 15,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  emptyFeedSubtext: {
    fontSize: 13,
    color: colors.textLight,
  },
  alertList: {
    marginTop: 4,
  },
  alertCard: {
    backgroundColor: '#0F1824',
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  alertCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  alertDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  alertTypeText: {
    fontSize: 11,
    fontWeight: 'bold',
    flex: 1,
  },
  alertTime: {
    fontSize: 11,
    color: colors.textLight,
  },
  alertMessage: {
    fontSize: 14,
    color: colors.white,
    lineHeight: 20,
  },
});
