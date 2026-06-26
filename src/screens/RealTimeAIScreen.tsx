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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { AppButton } from '../components/AppButton';
import { DashboardCard } from '../components/DashboardCard';
import { AppHeader } from '../components/AppHeader';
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

  const [customText, setCustomText] = useState('');
  const [isSendingCommand, setIsSendingCommand] = useState(false);
  const [commandResponse, setCommandResponse] = useState('');

  const prevIsListening = useRef(isListening);

  useEffect(() => {
    if (prevIsListening.current && !isListening && recognizedText.trim()) {
      handleSendVoiceCommand(recognizedText.trim());
    }
    prevIsListening.current = isListening;
  }, [isListening, recognizedText]);

  const handleSendVoiceCommand = async (text: string) => {
    if (!text.trim()) return;
    
    setIsSendingCommand(true);
    setCommandResponse('');

    try {
      const { response, data } = await apiPost('/ai/command/', { text }, false);
      
      if (response.ok) {
        const serverMsg =
          data && typeof data === 'object' && 'message' in data
            ? String(data.message)
            : 'Command received successfully!';
        
        setCommandResponse(serverMsg);
        ttsService.speak(serverMsg);
      } else {
        setCommandResponse(`Error: Server responded with code ${response.status}`);
      }
    } catch (err) {
      const demoResponse = `Processed command: "${text}" (Demo mode)`;
      setCommandResponse(demoResponse);
      ttsService.speak(demoResponse);
    } finally {
      setIsSendingCommand(false);
    }
  };

  const handleCustomSpeak = () => {
    if (customText.trim()) {
      ttsService.speak(customText.trim());
      setCustomText('');
    }
  };

  const handleTriggerQueueTest = () => {
    ttsService.speak('First alert: Car approaching from your right.');
    ttsService.speak('Second alert: Incoming call from doctor.');
    ttsService.speak('Third alert: Safe zone limits exceeded.');
  };

  const handleToggleListening = () => {
    if (isListening) {
      stopListening();
    } else {
      clearVoiceState();
      setCommandResponse('');
      startListening('en-US');
    }
  };

  const renderAlertItem = ({ item }: { item: AlertLogItem }) => {
    const isCritical = item.type === 'critical' || 
                       item.message.toLowerCase().includes('car') || 
                       item.message.toLowerCase().includes('approaching') || 
                       item.message.toLowerCase().includes('danger');
    const badgeColor = isCritical ? colors.emergency : colors.info;

    return (
      <View style={[styles.alertCard, isCritical && styles.alertCardCritical]}>
        <View style={styles.alertCardHeader}>
          <View style={[styles.alertDot, { backgroundColor: badgeColor }]} />
          <Text style={[styles.alertTypeText, { color: isCritical ? colors.emergency : colors.textPrimary }]}>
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

  const statusConfig = {
    connected: { label: 'CONNECTED', color: colors.success, icon: 'checkmark-circle' },
    connecting: { label: 'CONNECTING...', color: colors.warning, icon: 'sync' },
    disconnected: { label: 'OFFLINE', color: colors.emergency, icon: 'close-circle' },
  }[status];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader title="AI Assist Terminal" onBack={() => navigation.goBack()} />

      <ScrollView 
        style={styles.container} 
        contentContainerStyle={styles.scrollContent} 
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Connection Status Section */}
        <DashboardCard>
          <View style={styles.statusRow}>
            <Text style={styles.cardLabel}>Real-Time WebSocket Link</Text>
            <View style={[styles.statusBadge, { backgroundColor: statusConfig.color + '15' }]}>
              {status === 'connecting' ? (
                <ActivityIndicator size="small" color={statusConfig.color} style={{ marginRight: 4 }} />
              ) : (
                <Ionicons name={statusConfig.icon as any} size={15} color={statusConfig.color} style={{ marginRight: 4 }} />
              )}
              <Text style={[styles.statusBadgeText, { color: statusConfig.color }]}>{statusConfig.label}</Text>
            </View>
          </View>
          <Text style={styles.cardDesc}>
            SmartAid maintains a persistent socket to stream critical alerts and safety events from the sensor backend.
          </Text>
          {status === 'disconnected' && (
            <AppButton title="Reconnect Now" variant="outline" onPress={reconnect} style={styles.actionBtn} />
          )}
        </DashboardCard>

        {/* Voice Command Section */}
        <DashboardCard title="Speech Command Console">
          <Text style={styles.cardDesc}>
            Press the mic button to speak a command. The app will capture audio, process it, and request action from the backend.
          </Text>

          <View style={styles.voiceConsole}>
            <TouchableOpacity
              style={[
                styles.micButton,
                isListening ? styles.micButtonActive : { backgroundColor: colors.primary },
              ]}
              onPress={handleToggleListening}
              activeOpacity={0.8}
            >
              <Ionicons name={isListening ? "mic" : "mic-outline"} size={42} color={colors.white} />
            </TouchableOpacity>

            <Text style={[styles.listeningStateText, isListening && { color: colors.emergency }]}>
              {isListening ? 'LISTENING LIVE...' : voiceState === 'recognizing' ? 'TRANSCRIBING...' : 'Tap Mic to Start Voice Command'}
            </Text>
          </View>

          {!!recognizedText && (
            <View style={styles.transcriptBox}>
              <Text style={styles.boxLabel}>Live Audio Transcript Output:</Text>
              <Text style={styles.transcriptText}>"{recognizedText}"</Text>
            </View>
          )}

          {!!voiceError && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle-outline" size={18} color={colors.emergency} />
              <Text style={styles.errorText}>{voiceError}</Text>
            </View>
          )}

          {isSendingCommand && (
            <View style={styles.loadingRow}>
              <ActivityIndicator color={colors.primary} size="small" />
              <Text style={styles.loadingText}>Submitting to server...</Text>
            </View>
          )}

          {!!commandResponse && (
            <View style={styles.responseBox}>
              <Text style={styles.boxLabel}>AI Audio Response:</Text>
              <Text style={styles.responseText}>{commandResponse}</Text>
            </View>
          )}
        </DashboardCard>

        {/* Text-To-Speech Sandbox */}
        <DashboardCard title="Text-To-Speech Narrator Sandbox">
          <Text style={styles.cardDesc}>
            Test speech synthesis audio output and overlapping narration queue controls.
          </Text>

          <View style={styles.ttsInputContainer}>
            <TextInput
              style={styles.textInput}
              placeholder="Type message to speak aloud..."
              placeholderTextColor={colors.textSecondary}
              value={customText}
              onChangeText={setCustomText}
            />
            <TouchableOpacity style={styles.sendIconBtn} onPress={handleCustomSpeak} accessibilityLabel="Speak text">
              <Ionicons name="volume-high" size={22} color={colors.white} />
            </TouchableOpacity>
          </View>

          <View style={styles.ttsActionsRow}>
            <AppButton
              title="Test Overlap Queue"
              variant="outline"
              onPress={handleTriggerQueueTest}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Stop Narration"
              variant="danger"
              onPress={() => ttsService.stop()}
              style={{ flex: 1 }}
            />
          </View>
        </DashboardCard>

        {/* WebSocket Alerts Simulation Section */}
        <DashboardCard title="Simulate Socket Safety Alerts">
          <Text style={styles.cardDesc}>
            Trigger test alert events to verify live warning audio narration and display.
          </Text>

          <View style={styles.simulationGrid}>
            <TouchableOpacity
              style={[styles.simButton, { borderColor: colors.emergency, backgroundColor: '#FFF5F5' }]}
              onPress={() => simulateAlert('Danger! Car approaching rapidly from your left side.')}
            >
              <Ionicons name="car" size={18} color={colors.emergency} />
              <Text style={[styles.simButtonText, { color: colors.emergency }]}>Approaching Car</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.simButton, { borderColor: colors.primary, backgroundColor: '#FFFFFF' }]}
              onPress={() => simulateAlert('Alert: Safe zone boundary breached. Dependent exited school area.')}
            >
              <Ionicons name="exit-outline" size={18} color={colors.primary} />
              <Text style={[styles.simButtonText, { color: colors.primary }]}>Zone Breach</Text>
            </TouchableOpacity>
          </View>
        </DashboardCard>

        {/* Active WebSocket Alert Feed */}
        <DashboardCard>
          <View style={styles.alertFeedHeader}>
            <Text style={styles.cardLabel}>Real-Time Feed Log</Text>
            {alerts.length > 0 && (
              <TouchableOpacity onPress={clearAlerts} accessibilityLabel="Clear logs">
                <Text style={styles.clearBtnText}>Clear Logs</Text>
              </TouchableOpacity>
            )}
          </View>

          {alerts.length === 0 ? (
            <View style={styles.emptyFeed}>
              <Ionicons name="radio-outline" size={36} color={colors.textSecondary} />
              <Text style={styles.emptyFeedText}>Waiting for real-time safety logs...</Text>
              <Text style={styles.emptyFeedSubtext}>Use simulation buttons above to preview feed.</Text>
            </View>
          ) : (
            <FlatList
              data={alerts}
              renderItem={renderAlertItem}
              keyExtractor={(item) => item.id}
              scrollEnabled={false}
              style={styles.alertList}
            />
          )}
        </DashboardCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  cardLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  cardDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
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
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  actionBtn: {
    marginTop: 4,
    borderRadius: 10,
  },
  voiceConsole: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 10,
  },
  micButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 3,
  },
  micButtonActive: {
    backgroundColor: colors.emergency,
  },
  listeningStateText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  transcriptBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  boxLabel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '700',
    marginBottom: 4,
  },
  transcriptText: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '700',
    lineHeight: 20,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFF0F0',
    padding: 10,
    borderRadius: 8,
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#FFCDD2',
  },
  errorText: {
    fontSize: 12,
    color: colors.emergency,
    flex: 1,
    fontWeight: '600',
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
    justifyContent: 'center',
  },
  loadingText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  responseBox: {
    backgroundColor: '#FFFFFF',
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginTop: 10,
  },
  responseText: {
    fontSize: 14,
    color: colors.textPrimary,
    fontWeight: '700',
    lineHeight: 20,
  },
  ttsInputContainer: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  textInput: {
    flex: 1,
    height: 44,
    backgroundColor: '#FFFFFF',
    color: colors.textPrimary,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14,
    fontWeight: '600',
  },
  sendIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: colors.info,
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
    fontSize: 13,
    fontWeight: '700',
  },
  alertFeedHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  clearBtnText: {
    color: colors.textLight,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyFeed: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 6,
  },
  emptyFeedText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptyFeedSubtext: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  alertList: {
    marginTop: 4,
  },
  alertCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  alertCardCritical: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FFCDD2',
  },
  alertCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  alertDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },
  alertTypeText: {
    fontSize: 10,
    fontWeight: '800',
    flex: 1,
  },
  alertTime: {
    fontSize: 10,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  alertMessage: {
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '600',
    lineHeight: 18,
  },
});
