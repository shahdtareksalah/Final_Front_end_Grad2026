import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppInput } from '../components/AppInput';
import { AppButton } from '../components/AppButton';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';
import { AuthContext } from '../context/AuthContext';
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';

export function EmergencyContactScreen({ navigation }: any) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [relationship, setRelationship] = useState('');
  const { setEmergencyPhone } = useSafety();
  const auth = useContext(AuthContext);

  const handleSave = async () => {
    await setEmergencyPhone(phone);
    if (auth?.user?.role === 'visually_impaired') {
      navigation.replace('CameraAssistance');
    } else {
      navigation.replace('Home');
    }
  };

  const handleSkip = () => {
    if (auth?.user?.role === 'visually_impaired') {
      navigation.replace('CameraAssistance');
    } else {
      navigation.replace('Home');
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader title="Emergency Setup" onBack={handleSkip} />
      
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View style={styles.iconBox}>
              <Ionicons name="shield-checkmark" size={32} color={colors.white} />
            </View>
            <Text style={styles.title}>Emergency Contact Setup</Text>
            <Text style={styles.subtitle}>
              Configure a trusted representative who will be automatically alerted if an emergency is triggered.
            </Text>
          </View>

          <DashboardCard style={styles.formCard}>
            <AppInput
              label="Full Name"
              value={fullName}
              onChangeText={setFullName}
              placeholder="Enter full name"
              icon="person-outline"
            />
            <AppInput
              label="Phone Number"
              value={phone}
              onChangeText={setPhone}
              placeholder="+1 (555) 000-0000"
              icon="call-outline"
              keyboardType="phone-pad"
            />
            <AppInput
              label="Relationship"
              value={relationship}
              onChangeText={setRelationship}
              placeholder="e.g. Mother, Father, Spouse"
              icon="heart-outline"
            />

            <View style={styles.infoBox}>
              <Ionicons name="information-circle" size={20} color={colors.primary} />
              <Text style={styles.infoText}>
                During emergencies, this number is used for automated calls and alerts.
              </Text>
            </View>
          </DashboardCard>

          <View style={styles.actionsContainer}>
            <AppButton
              title="Save & Proceed"
              onPress={() => void handleSave()}
              style={styles.saveBtn}
            />
            <AppButton
              title="Configure Later"
              variant="outline"
              onPress={handleSkip}
              style={styles.skipBtn}
            />
          </View>
          
          <Text style={styles.footer}>You can easily update emergency numbers anytime from Settings</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: 32,
  },
  header: {
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 24,
    marginBottom: 16,
  },
  iconBox: {
    width: 60,
    height: 60,
    borderRadius: 16,
    backgroundColor: colors.primary, // Brand Navy #1A3D63
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: 10,
  },
  formCard: {
    marginHorizontal: 20,
    padding: 16,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    borderRadius: 10,
    padding: 12,
    marginTop: 8,
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  actionsContainer: {
    marginHorizontal: 20,
    marginTop: 20,
    gap: 12,
  },
  saveBtn: {
    width: '100%',
  },
  skipBtn: {
    width: '100%',
  },
  footer: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 20,
    paddingHorizontal: 32,
    fontWeight: '500',
  },
});
