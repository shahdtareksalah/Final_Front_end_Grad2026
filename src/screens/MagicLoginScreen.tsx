import React, { useEffect, useRef, useState, useContext } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { magicLogin, saveTokens, apiGet } from '../api/client';
import { setCurrentUserId } from '../context/CallContext';
import { colors } from '../theme/colors';
import { AuthContext } from '../context/AuthContext';

type Status = 'loading' | 'success' | 'error' | 'expired';

export function MagicLoginScreen({ navigation, route }: any) {
  const auth = useContext(AuthContext);
  const token = route?.params?.token as string | undefined;
  const [status, setStatus] = useState<Status>('loading');
  const [message, setMessage] = useState('Logging you in...');
  const spokenRef = useRef(false);

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Invalid login link.');
      return;
    }

    let cancelled = false;
    (async () => {
      const { response, data } = await magicLogin(token);
      if (cancelled) return;
      if (response?.ok && data?.access) {
        await saveTokens({ access: data.access, refresh: data.refresh });
        const userData = data as { user?: { id?: string; role?: string; [key: string]: unknown } };
        let userRole = '';
        if (userData?.user) {
          await AsyncStorage.setItem('user_profile', JSON.stringify(userData.user));
          if (typeof userData.user.id === 'string') {
            setCurrentUserId(userData.user.id);
          }
          if (typeof userData.user.role === 'string') {
            userRole = userData.user.role;
          }
        }

        try {
          const { response: meRes, data: meData } = await apiGet('/users/me/');
          if (meRes.ok && meData) {
            auth.setUser(meData as any);
            userRole = (meData as any).role || userRole;
          }
        } catch (err) {
          console.warn('Failed to fetch user profile in magic login', err);
        }

        setStatus('success');
        setMessage('Logged in successfully!');
        setTimeout(() => {
          if (!cancelled) {
            if (userRole === 'visually_impaired') {
              navigation.replace('CameraAssistance');
            } else {
              navigation.replace('Home');
            }
          }
        }, 800);
      } else if (data?.code === 'token_expired') {
        setStatus('expired');
        setMessage(data.error || 'Login link has expired.');
      } else {
        setStatus('error');
        setMessage(data?.error || 'Login failed. The link may be invalid.');
      }
    })();

    return () => { cancelled = true; };
  }, [token, navigation]);

  useEffect(() => {
    if (status !== 'loading' && !spokenRef.current) {
      spokenRef.current = true;
      Speech.speak(message, { rate: 0.85 });
    }
  }, [status, message]);

  if (status === 'loading') {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.container}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Logging you in...</Text>
        </View>
      </SafeAreaView>
    );
  }

  const iconName = status === 'success' ? 'checkmark-circle' : 'alert-circle';
  const iconColor = status === 'success' ? colors.success : colors.error;

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.card}>
          <Ionicons name={iconName} size={72} color={iconColor} style={{ marginBottom: 16 }} />
          <Text style={styles.title}>
            {status === 'success' ? 'Welcome!' :
              status === 'expired' ? 'Link Expired' :
                'Login Failed'}
          </Text>
          <Text style={styles.message}>{message}</Text>

          <TouchableOpacity
            style={styles.button}
            onPress={() => navigation.replace('Login')}
            accessibilityLabel="Go to login"
            accessibilityRole="button"
          >
            <Ionicons name="log-in-outline" size={20} color={colors.white} />
            <Text style={styles.buttonText}>Go to Login</Text>
          </TouchableOpacity>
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
  loadingText: {
    fontSize: 16,
    color: colors.textSecondary,
    marginTop: 16,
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
