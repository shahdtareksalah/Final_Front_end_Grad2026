import React, { useState, useRef, useEffect, useContext } from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Speech from 'expo-speech';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiPost, apiGet, saveTokens, resendVerification, loginMagic, getSavedPassword, savePassword } from '../api/client';
import { AuthContext } from '../context/AuthContext';
import { AuthIllustration } from '../components/AuthIllustration';
import { authTheme } from '../theme/authTheme';
import { buildPushTokenBody, registerForPushNotifications, syncPushTokenToBackend } from '../services/notificationService';
import { setCurrentUserId } from '../context/CallContext';
import { WelcomeVoiceGate, VoiceGateChoice } from '../components/WelcomeVoiceGate';
import { VoiceFormAssistant, AssistantField } from '../components/VoiceFormAssistant';

const { colors, radius, spacing } = authTheme;

const LOGIN_FIELDS: AssistantField[] = [
  { key: 'email', prompt: 'Please say your email address.' },
];

export function LoginScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const auth = useContext(AuthContext);

  const [needsVerification, setNeedsVerification] = useState(false);
  const [verifyEmail, setVerifyEmail] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resending, setResending] = useState(false);
  const ttsSpoken = useRef(false);

  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [magicLinkEmail, setMagicLinkEmail] = useState('');
  const [sendingMagic, setSendingMagic] = useState(false);

  const [voiceMode, setVoiceMode] = useState<'gate' | 'form' | 'none'>('gate');

  // 💡 ضفنا الـ Refs بتاعتها هنا للتحكم الذكي بالكيبورد
  const emailInputRef = useRef<TextInput>(null);
  const passwordInputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!email.trim()) return;
    (async () => {
      const saved = await getSavedPassword(email);
      if (saved) {
        setPassword(saved);
      }
    })();
  }, [email]);

  useEffect(() => {
    if (needsVerification && !ttsSpoken.current) {
      ttsSpoken.current = true;
      Speech.speak(`Your email ${verifyEmail} has not been verified yet. Please check your inbox.`, { rate: 0.85 });
    }
  }, [needsVerification, verifyEmail]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const id = setInterval(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(id);
  }, [resendCooldown]);

  const handleGateChoice = (choice: VoiceGateChoice) => {
    if (choice === 'login') {
      setVoiceMode('form');
    } else if (choice === 'register') {
      setVoiceMode('none');
      navigation.navigate('CreateAccount', { voiceStart: true });
    } else {
      setVoiceMode('none');
    }
  };

  const handleFieldUpdate = (key: string, value: string) => {
    if (key === 'email') setEmail(value);
  };

  const handleSignIn = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please enter email and password');
      return;
    }

    setLoading(true);
    try {
      const pushRegistration = await registerForPushNotifications();
      const { response, data } = await apiPost('/users/login/', {
        email,
        password,
        ...buildPushTokenBody(pushRegistration.token),
      }, false);

      if (response.ok) {
        if (data && typeof data === 'object') {
          const tokenPayload = data as { access?: string; refresh?: string };
          await saveTokens({ access: tokenPayload.access, refresh: tokenPayload.refresh });

          const userData = data as { user?: Record<string, unknown> };
          if (userData?.user) {
            await AsyncStorage.setItem('user_profile', JSON.stringify(userData.user));
            if (typeof userData.user.id === 'string') {
              setCurrentUserId(userData.user.id);
            }
          }

          if (password) {
            await savePassword(email, password);
          }

          await syncPushTokenToBackend();
        }

        let userRole = '';
        const userData = data as { user?: { role?: string; [key: string]: any } };
        if (userData?.user?.role) {
          userRole = userData.user.role;
        }

        const { response: meRes, data: meData } = await apiGet('/users/me/');
        if (meRes.ok && meData) {
          auth.setUser(meData as any);
          userRole = (meData as any).role || userRole;
        }

        if (userRole === 'visually_impaired') {
          navigation.replace('CameraAssistance');
        } else {
          navigation.replace('Home');
        }
        return;
      }

      if (data && typeof data === 'object' && (data as any).code === 'email_not_verified') {
        setVerifyEmail((data as any).email || email);
        setNeedsVerification(true);
        ttsSpoken.current = false;
        setLoading(false);
        return;
      }

      const apiMessage = (data && typeof data === 'object' && ('message' in data || 'detail' in data))
        ? String((data as any).message || (data as any).detail)
        : 'Login failed';
      Alert.alert('Sign In Failed', apiMessage);
    } catch (error: any) {
      Alert.alert('Connection Error', error?.message || 'Network request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (resendCooldown > 0 || resending) return;
    setResending(true);
    try {
      const { response, data } = await resendVerification(verifyEmail);
      if (response?.ok) {
        Alert.alert('Verification Sent', 'Please check your email inbox.');
      } else {
        Alert.alert('Error', (data as any)?.error || 'Failed to resend.');
      }
    } catch {
      Alert.alert('Error', 'Network error.');
    } finally {
      setResending(false);
      setResendCooldown(60);
    }
  };

  const handleSendMagicLink = async () => {
    if (!email) {
      Alert.alert('Error', 'Please enter your email first.');
      return;
    }
    if (sendingMagic) return;
    setSendingMagic(true);
    try {
      const { response, data } = await loginMagic(email);
      if (response?.ok) {
        setMagicLinkSent(true);
        setMagicLinkEmail(email);
        Speech.speak('Magic link sent. Please check your email.', { rate: 0.85 });
      } else {
        Alert.alert('Error', (data as any)?.error || 'Failed to send magic link.');
      }
    } catch {
      Alert.alert('Error', 'Network error.');
    } finally {
      setSendingMagic(false);
    }
  };

  if (magicLinkSent) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.verificationContainer}>
          <View style={[styles.card, { marginTop: 0, alignItems: 'center', paddingVertical: 40, borderRadius: radius.card }]}>
            <Ionicons name="mail-unread-outline" size={72} color={colors.gradientStart} style={{ marginBottom: 16 }} />
            <Text style={styles.title}>Magic Link Sent</Text>
            <Text style={styles.verificationText}>
              A magic link has been sent to{'\n'}
              <Text style={{ fontWeight: '700', color: colors.textPrimary }}>{magicLinkEmail}</Text>
              {'\n\n'}Tap it to automatically log in.
            </Text>
            <TouchableOpacity onPress={() => { setMagicLinkSent(false); setSendingMagic(false); }}>
              <Text style={styles.bold}>Back to Login</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.container}>
          <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>

            <View style={styles.header}>
              <Text style={styles.logoText}>trusty.</Text>
              <AuthIllustration size={120} />
            </View>

            {voiceMode === 'gate' && (
              <WelcomeVoiceGate onChoice={handleGateChoice} />
            )}

            <View style={styles.card}>
              <Text style={styles.title}>Sign In</Text>

              {needsVerification && (
                <View style={styles.verifyBanner}>
                  <Ionicons name="mail-unread-outline" size={28} color="#FF9800" style={{ marginBottom: 4 }} />
                  <Text style={styles.verifyBannerTitle}>Email Not Verified</Text>
                  <Text style={styles.verifyBannerText}>
                    Please verify <Text style={{ fontWeight: '700' }}>{verifyEmail}</Text> before signing in.
                  </Text>
                  <TouchableOpacity style={[styles.verifyResendBtn, resendCooldown > 0 && styles.verifyResendBtnDisabled]} onPress={handleResendVerification} disabled={resendCooldown > 0 || resending}>
                    <Text style={{ color: '#fff', fontSize: 13, fontWeight: '600' }}>
                      {resending ? 'Sending...' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend verification'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setNeedsVerification(false)}>
                    <Text style={styles.verifyDismiss}>Try another email</Text>
                  </TouchableOpacity>
                </View>
              )}

              {voiceMode === 'form' && (
                <VoiceFormAssistant
                  fields={LOGIN_FIELDS}
                  onFieldUpdate={handleFieldUpdate}
                  onComplete={() => {
                    setVoiceMode('none');
                    // 💡 الميزة بتاعتها: تحويل الـ focus أوتوماتيك للباسورد بعد انتهاء الفويس
                    setTimeout(() => passwordInputRef.current?.focus(), 300);
                  }}
                  autoStart
                  prelude="To sign in, I need your email address."
                />
              )}

              <View style={styles.field}>
                <Text style={styles.label}>Email Address</Text>
                {/* 💡 ربطنا الـ emailInputRef هنا */}
                <TextInput ref={emailInputRef} style={styles.input} value={email} onChangeText={setEmail} placeholder="example@gmail.com" placeholderTextColor={colors.placeholder} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
              </View>

              <View style={styles.field}>
                <Text style={styles.label}>Password</Text>
                <View style={styles.inputRow}>
                  {/* 💡 ربطنا الـ passwordInputRef هنا */}
                  <TextInput ref={passwordInputRef} style={styles.inputFlex} value={password} onChangeText={setPassword} placeholder="Enter your password" placeholderTextColor={colors.placeholder} secureTextEntry={!showPassword} />
                  <TouchableOpacity onPress={() => setShowPassword(v => !v)} hitSlop={8}>
                    <Ionicons name={showPassword ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.placeholder} />
                  </TouchableOpacity>
                </View>
              </View>

              <TouchableOpacity style={[styles.primaryBtn, { marginBottom: 12 }]} onPress={handleSignIn} disabled={loading} activeOpacity={0.85}>
                <LinearGradient colors={[colors.gradientStart, colors.gradientEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.gradientFill}>
                  <Text style={styles.primaryBtnText}>{loading ? 'Signing In...' : 'Sign In'}</Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity style={styles.magicLinkRow} onPress={handleSendMagicLink} disabled={sendingMagic}>
                <Ionicons name="link-outline" size={16} color={colors.gradientStart} />
                <Text style={styles.magicLinkText}>{sendingMagic ? 'Sending...' : 'Send magic link instead'}</Text>
              </TouchableOpacity>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>Or sign in with</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialRow}>
                <TouchableOpacity style={styles.socialBtn} onPress={() => Alert.alert('Coming soon')}>
                  <Ionicons name="logo-google" size={18} color={colors.google} />
                  <Text style={styles.socialText}>Google</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.socialBtn} onPress={() => Alert.alert('Coming soon')}>
                  <Ionicons name="logo-facebook" size={18} color={colors.facebook} />
                  <Text style={styles.socialText}>Facebook</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity style={styles.footerLink} onPress={() => navigation.navigate('Signup')}>
              <Text style={styles.footerText}>Don't have an account? <Text style={styles.bold}>Sign Up</Text></Text>
            </TouchableOpacity>
          </ScrollView>
        </KeyboardAvoidingView>
      </TouchableWithoutFeedback>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.pageBackground },
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },
  header: { paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  logoText: { fontSize: 32, fontWeight: '800', color: colors.textPrimary },
  card: { backgroundColor: colors.card, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card, marginTop: -18, paddingHorizontal: 24, paddingTop: 30, paddingBottom: 16, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.04, shadowRadius: 16, elevation: 6, width: '100%' },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 24, color: colors.textPrimary },
  field: { marginBottom: spacing.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.label, marginBottom: 8 },
  input: { borderWidth: 1.5, borderColor: colors.inputBorder, backgroundColor: colors.inputBackground, borderRadius: radius.input, paddingHorizontal: 16, paddingVertical: 14, fontSize: 15, color: colors.textPrimary },
  inputRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1.5, borderColor: colors.inputBorder, backgroundColor: colors.inputBackground, borderRadius: radius.input, paddingHorizontal: 16 },
  inputFlex: { flex: 1, paddingVertical: 14, fontSize: 15, color: colors.textPrimary },
  primaryBtn: { marginTop: 8, borderRadius: radius.button, overflow: 'hidden' },
  gradientFill: { height: 56, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 22, marginBottom: 18 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.divider },
  dividerText: { marginHorizontal: 12, color: colors.dividerText, fontSize: 13 },
  socialRow: { flexDirection: 'row', gap: 12 },
  socialBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5, borderColor: colors.socialBorder, borderRadius: radius.input, paddingVertical: 13 },
  socialText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  footerLink: { marginTop: 24, alignItems: 'center' },
  footerText: { color: colors.textSecondary, fontSize: 15 },
  bold: { fontWeight: '700', color: colors.label },
  magicLinkRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 6 },
  magicLinkText: { fontSize: 14, color: colors.gradientStart, fontWeight: '600' },
  verificationContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  verificationText: { fontSize: 15, color: colors.textSecondary, textAlign: 'center', lineHeight: 22, marginVertical: 20 },
  verifyBanner: { backgroundColor: '#FFF8E1', borderRadius: 14, padding: 16, marginBottom: 16, alignItems: 'center', borderWidth: 1, borderColor: '#FFE082' },
  verifyBannerTitle: { fontSize: 16, fontWeight: '700', color: colors.textPrimary, marginBottom: 6 },
  verifyBannerText: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', lineHeight: 19, marginBottom: 12 },
  verifyResendBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.gradientStart, paddingVertical: 10, paddingHorizontal: 18, borderRadius: 10, marginBottom: 8 },
  verifyResendBtnDisabled: { backgroundColor: colors.inputBorder },
  verifyDismiss: { fontSize: 12, color: colors.label, fontWeight: '600' },
});