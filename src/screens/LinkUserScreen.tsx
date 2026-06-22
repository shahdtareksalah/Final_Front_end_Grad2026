import React, { useState } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Input } from '../components/Input';
import { Button } from '../components/Button';
import { apiPost } from '../api/client';
import { colors } from '../theme/colors';

function getApiErrorMessage(data: unknown, fallback: string) {
  if (data && typeof data === 'object') {
    const payload = data as { message?: unknown; detail?: unknown; dependent_email?: unknown; email?: unknown };
    if (typeof payload.message === 'string' && payload.message.trim()) return payload.message;
    if (typeof payload.detail === 'string' && payload.detail.trim()) return payload.detail;
    if (Array.isArray(payload.dependent_email) && payload.dependent_email.length > 0) {
      const firstError = payload.dependent_email[0];
      if (typeof firstError === 'string' && firstError.trim()) return firstError;
    }
    if (Array.isArray(payload.email) && payload.email.length > 0) {
      const firstError = payload.email[0];
      if (typeof firstError === 'string' && firstError.trim()) return firstError;
    }
  }
  if (typeof data === 'string' && data.trim()) return data;
  return fallback;
}

export function LinkUserScreen({ navigation }: any) {
  const [userEmail, setUserEmail] = useState('');
  const [loading, setLoading] = useState(false);

  const navigateToDashboard = () => {
    // 💡 بنخليه يروح لـ ParentDashboard الاسم الأساسي بتاعك والـ Dashboard كـ Backup
    navigation.reset({
      index: 0,
      routes: [{ name: 'ParentDashboard' }],
    });
  };

  const handleLinkUser = async () => {
    const trimmedEmail = userEmail.trim();
    if (!trimmedEmail) {
      Alert.alert('Missing Email', "Please enter the user's email.");
      return;
    }

    setLoading(true);
    try {
      // 💡 عدلنا الـ endpoint للصح بتاع الـ users متوافقاً مع الـ Context الجديد
      const { response, data } = await apiPost('/users/link/', {
        email: trimmedEmail,
      });

      if (response.ok) {
        Alert.alert('Success', 'User linked successfully.');
        navigateToDashboard();
        return;
      }

      console.log('[LinkUser] Request failed', {
        status: response.status,
        url: '/users/link/',
        requestBody: { email: trimmedEmail },
        responseData: data,
      });
      const errorMessage = getApiErrorMessage(
        data,
        'Unable to link user. Please verify the email and try again.'
      );
      Alert.alert('Link Failed', errorMessage);
    } catch (error: any) {
      console.log('[LinkUser] Network/Unexpected error', {
        message: error?.message,
        name: error?.name,
        stack: error?.stack,
      });
      Alert.alert('Network Error', error?.message || 'Unable to connect to the server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.container}
        >
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <View style={styles.header}>
              <View style={styles.logo}>
                <Ionicons name="people-outline" size={32} color={colors.white} />
              </View>
              <Text style={styles.title}>Link User</Text>
              <Text style={styles.subtitle}>
                Add a user's registered email to connect location tracking.
              </Text>
            </View>

            <View style={styles.card}>
              <Input
                label="User's Email"
                value={userEmail}
                onChangeText={setUserEmail}
                placeholder="example@mail.com"
                keyboardType="email-address"
                icon={<Ionicons name="mail-outline" size={20} color={colors.textPrimary} />}
              />

              <Button title="Link" onPress={handleLinkUser} loading={loading} style={styles.linkButton} />
              <Button
                title="Skip for now"
                onPress={navigateToDashboard}
                variant="outline"
                disabled={loading}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 24,
  },
  logo: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  card: {
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 18,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
  },
  linkButton: {
    marginTop: 4,
    marginBottom: 12,
  },
});