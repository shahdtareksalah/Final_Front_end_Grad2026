import React, { useRef, useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { VoiceRecorder } from '../components/VoiceRecorder';
import { CommandRegistry, executeCommand } from '../services/voice/commands';
import { colors } from '../theme/colors';
import type { VoiceCommand } from '../types/voice';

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
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" color={colors.white} size={24} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Voice Navigation</Text>
      </View>

      <View style={styles.body}>
        <VoiceRecorder onTranscriptionComplete={handleTranscription} />

        {matchedCommand && (
          <View style={styles.commandBox}>
            <Text style={styles.commandLabel}>Navigating to</Text>
            <Text style={styles.commandText}>{matchedCommand.screen}</Text>
          </View>
        )}

        <View style={styles.resultBox}>
          <Text style={styles.resultLabel}>Transcribed text</Text>
          <Text style={styles.resultText}>
            {transcribedText || 'Say a command like "Login", "Sign in", or "Create account".'}
          </Text>
        </View>

        <View style={styles.helpBox}>
          <Text style={styles.helpTitle}>Available commands</Text>
          {registry.getAll().map((cmd) => (
            <Text key={cmd.id} style={styles.helpItem}>
              {cmd.phrases.slice(0, 2).join(', ')} → {cmd.screen}
            </Text>
          ))}
        </View>
      </View>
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
  body: { flex: 1, padding: 24, gap: 16 },
  commandBox: {
    backgroundColor: colors.success,
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  commandLabel: { color: colors.white, fontSize: 12, fontWeight: '600' },
  commandText: { color: colors.white, fontSize: 18, fontWeight: '700' },
  resultBox: {
    backgroundColor: colors.cardDark,
    borderRadius: 12,
    padding: 16,
    minHeight: 80,
  },
  resultLabel: { color: colors.textLight, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  resultText: { color: colors.white, fontSize: 16, lineHeight: 24 },
  helpBox: {
    backgroundColor: colors.cardDark,
    borderRadius: 12,
    padding: 16,
  },
  helpTitle: { color: colors.textLight, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  helpItem: { color: colors.textSecondary, fontSize: 12, lineHeight: 20 },
});
