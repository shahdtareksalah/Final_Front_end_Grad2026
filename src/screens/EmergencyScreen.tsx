import React from 'react';
import { Alert, View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Design System Components
import { AppHeader } from '../components/AppHeader';
import { AppButton } from '../components/AppButton';

export function EmergencyScreen({ navigation }: any) {
  const { sendEmergency } = useSafety();
  const [isParent, setIsParent] = React.useState(false);

  React.useEffect(() => {
    const checkRole = async () => {
      try {
        const profileStr = await AsyncStorage.getItem('user_profile');
        if (profileStr) {
          const profile = JSON.parse(profileStr);
          if (profile.role === 'parent') {
            setIsParent(true);
          }
        }
      } catch (err) {
        console.warn('Failed to parse user profile', err);
      }
    };
    checkRole();
  }, []);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader
        title="SOS Emergency"
        onBack={() => navigation.goBack()}
      />

      <View style={styles.container}>
        <View style={styles.ringContainer}>
          <View style={[styles.outerRing, isParent && styles.disabledRing]} />
          <View style={[styles.middleRing, isParent && styles.disabledRing]} />
          <AppButton
            title="EMERGENCY"
            variant="danger"
            onPress={async () => {
              if (isParent) {
                Alert.alert('Action Disabled', 'SOS is only available for children.');
                return;
              }
              try {
                await sendEmergency('manual');
              } catch (error) {
                const message = error instanceof Error ? error.message : 'Emergency failed';
                Alert.alert('Emergency Error', message);
              }
            }}
            icon="warning"
            style={[styles.emergencyButton, isParent && styles.disabledButton]}
            textStyle={styles.emergencyLabel}
          />
        </View>

        <Text style={styles.instruction}>
          {isParent ? 'SOS is Available for Children Only' : 'Press the button to broadcast an SOS panic alert to all emergency contacts.'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingBottom: 64,
  },
  ringContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 280,
    height: 280,
    marginBottom: 40,
  },
  outerRing: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: '#FFEBEE',
    opacity: 0.5,
  },
  middleRing: {
    position: 'absolute',
    width: 230,
    height: 230,
    borderRadius: 115,
    backgroundColor: '#FFCDD2',
    opacity: 0.6,
  },
  disabledRing: {
    backgroundColor: '#E5E7EB',
  },
  emergencyButton: {
    width: 170,
    height: 170,
    borderRadius: 85,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 8,
    shadowColor: colors.emergency,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
  },
  disabledButton: {
    backgroundColor: '#9CA3AF',
    shadowColor: '#9CA3AF',
  },
  emergencyLabel: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.white,
    letterSpacing: 1,
  },
  instruction: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginTop: 20,
  },
});
