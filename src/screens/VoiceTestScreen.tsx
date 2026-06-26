import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { CommandRegistry, executeCommand } from '../services/voice/commands';
import { colors } from '../theme/colors';
import type { VoiceCommand } from '../types/voice';
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';

type Props = {
  navigation: any;
};

const registry = new CommandRegistry();

export function VoiceTestScreen({ navigation }: Props) {
  const [transcribedText, setTranscribedText] = useState('');
  const [matchedCommand, setMatchedCommand] = useState<VoiceCommand | null>(null);

  const handleTranscription = (text: string) => {
    setTranscribedText(text);

    const cmd = registry.match(text);
    if (cmd) {
      setMatchedCommand(cmd);
      executeCommand(cmd);
    } else {
      setMatchedCommand(null);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader title="Voice Setup & Commands" onBack={() => navigation.goBack()} />

      <ScrollView 
        style={styles.scroll} 
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <DashboardCard title="Voice Assistant setup">
          <Text style={styles.cardDesc}>
            Test microphone calibration and voice navigation commands. Say a phrase aloud to trigger page redirects.
          </Text>
          <View style={styles.recorderContainer}>
            <VoiceRecorder onTranscriptionComplete={handleTranscription} />
          </View>
        </DashboardCard>

        {matchedCommand && (
          <View style={styles.matchedCommandBadge}>
            <View style={styles.badgeHeader}>
              <Ionicons name="sparkles" size={16} color={colors.primary} />
              <Text style={styles.matchedTitle}>Executing Command</Text>
            </View>
            <Text style={styles.matchedText}>Navigating to screen: {matchedCommand.screen}</Text>
          </View>
        )}

        <DashboardCard title="Live Audio Transcript">
          <View style={styles.transcriptBox}>
            <Text style={styles.transcriptText}>
              {transcribedText ? `"${transcribedText}"` : 'Awaiting speech... Say a phrase like "open dashboard" or "sign in".'}
            </Text>
          </View>
        </DashboardCard>

        <DashboardCard title="Supported Voice Phrases">
          <Text style={styles.cardDesc}>
            The system listens for specific target keywords to navigate the app hands-free:
          </Text>
          {registry.getAll().map((cmd) => (
            <View key={cmd.id} style={styles.commandRow}>
              <View style={styles.commandPhrases}>
                <Ionicons name="mic-outline" size={14} color={colors.primary} />
                <Text style={styles.phraseText} numberOfLines={1}>
                  "{cmd.phrases.slice(0, 2).join('" or "')}"
                </Text>
              </View>
              <View style={styles.arrowIcon}>
                <Ionicons name="arrow-forward" size={12} color={colors.textSecondary} />
              </View>
              <Text style={styles.commandScreenText}>{cmd.screen}</Text>
            </View>
          ))}
        </DashboardCard>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  cardDesc: {
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
    marginBottom: 12,
  },
  recorderContainer: {
    alignItems: 'center',
    paddingVertical: 16,
  },
  matchedCommandBadge: {
    backgroundColor: '#E8F5E9',
    borderColor: '#A5D6A7',
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginHorizontal: 20,
    marginVertical: 6,
    gap: 4,
  },
  badgeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matchedTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#2E7D32',
    letterSpacing: 0.5,
  },
  matchedText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1B5E20',
  },
  transcriptBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    minHeight: 70,
    justifyContent: 'center',
  },
  transcriptText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
    lineHeight: 20,
    fontStyle: 'italic',
  },
  commandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(26, 61, 99, 0.12)',
    justifyContent: 'space-between',
  },
  commandPhrases: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  phraseText: {
    fontSize: 13,
    color: colors.textPrimary,
    fontWeight: '700',
  },
  arrowIcon: {
    paddingHorizontal: 8,
  },
  commandScreenText: {
    fontSize: 12,
    fontWeight: '800',
    color: colors.textSecondary,
  },
});
