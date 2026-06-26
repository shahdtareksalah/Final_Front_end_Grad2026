import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import { verifyEmail } from '../api/client';
import { colors } from '../theme/colors';

type Status = 'verifying' | 'success' | 'error' | 'expired';

export function VerifyEmailScreen({ navigation, route }: any) {
  const token = route?.params?.token as string | undefined;
  const [status, setStatus] = useState<Status>('verifying');
  const [message, setMessage] = useState('Verifying your email...');
  const spokenRef = useRef(false);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Invalid verification link.');
      return;
    }

    let cancelled = false;
    (async () => {
      const { response, data } = await verifyEmail(token);
      if (cancelled) return;
      if (response?.ok && data?.message) {
        setStatus('success');
        setMessage(data.message);
      } else if (data?.code === 'token_expired') {
        setStatus('expired');
        setMessage(data.error || 'Verification link has expired.');
      } else {
        setStatus('error');
        setMessage(data?.error || 'Verification failed. The link may be invalid.');
      }
    })();

    return () => { cancelled = true; };
  }, [token]);

  useEffect(() => {
    if (status !== 'verifying' && !spokenRef.current) {
      spokenRef.current = true;
      Speech.speak(message, { rate: 0.85 });
    }
  }, [status, message]);

  const iconName = status === 'success' ? 'checkmark-circle' :
    status === 'verifying' ? 'hourglass' : 'alert-circle';

  const iconColor = status === 'success' ? colors.success :
    status === 'verifying' ? colors.warning : colors.error;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.card}>
          <Ionicons name={iconName} size={72} color={iconColor} style={styles.icon} />
          <Text style={styles.title}>
            {status === 'verifying' ? 'Verifying...' :
              status === 'success' ? 'Email Verified!' :
                status === 'expired' ? 'Link Expired' :
                  'Verification Failed'}
          </Text>
          <Text style={styles.message}>{message}</Text>

          {status !== 'verifying' && (
            <TouchableOpacity
              style={styles.button}
              onPress={() => navigation.replace('Login')}
              accessibilityLabel="Go to login"
              accessibilityRole="button"
            >
              <Ionicons name="log-in-outline" size={20} color={colors.white} />
              <Text style={styles.buttonText}>Go to Login</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
    width: '100%',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },
  icon: { marginBottom: 16 },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
    textAlign: 'center',
  },
  message: {
    fontSize: 15,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 14,
    gap: 8,
  },
  buttonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '600',
  },
});
