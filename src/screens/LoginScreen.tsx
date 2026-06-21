import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiPost, apiGet, saveTokens } from '../api/client';
import { AuthContext } from '../context/AuthContext';
import { AuthIllustration } from '../components/AuthIllustration';
import { authTheme } from '../theme/authTheme';

const { colors, radius, spacing } = authTheme;

export function LoginScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const auth = useContext(AuthContext);

  // Sign-in logic is unchanged from the original screen.
  const handleSignIn = async () => {
    if (!email || !password) {
      Alert.alert('Error', 'Please enter email and password');
      return;
    }

    setLoading(true);
    try {
      const { response, data } = await apiPost('/users/login/', { email, password }, false);

      if (response.ok) {
        if (data && typeof data === 'object') {
          const tokenPayload = data as { access?: string; refresh?: string };
          await saveTokens({ access: tokenPayload.access, refresh: tokenPayload.refresh });
        }
        const { response: meRes, data: meData } = await apiGet('/users/me/');
        let userRole = '';
        if (meRes.ok && meData) {
          auth.setUser(meData as any);
          userRole = (meData as any).role;
        }
        if (userRole === 'visually_impaired') {
          navigation.replace('CameraAssistance');
        } else {
          navigation.replace('Home');
        }
        return;
      }

      const apiMessage = (data && typeof data === 'object' && ('message' in data || 'detail' in data)
          ? String((data as { message?: string; detail?: string }).message || (data as { detail?: string }).detail)
          : null) || 'Login failed';

      Alert.alert('Sign In Failed', apiMessage);
    } catch (error: any) {
      Alert.alert('Connection Error', error?.message || 'Network request failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.container}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.logoText}>trusty.</Text>
            <AuthIllustration size={120} />
          </View>

          {/* Card */}
          <View style={styles.card}>
            <Text style={styles.title}>Sign In</Text>

            <View style={styles.field}>
              <Text style={styles.label}>Email Address</Text>
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={setEmail}
                placeholder="example@gmail.com"
                placeholderTextColor={colors.placeholder}
                keyboardType="email-address"
                autoCapitalize="none"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Password</Text>
              <View style={styles.inputRow}>
                <TextInput
                  style={styles.inputFlex}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="example_1"
                  placeholderTextColor={colors.placeholder}
                  secureTextEntry={!showPassword}
                />
                <TouchableOpacity onPress={() => setShowPassword(v => !v)} hitSlop={8}>
                  <Ionicons
                    name={showPassword ? 'eye-outline' : 'eye-off-outline'}
                    size={20}
                    color={colors.placeholder}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleSignIn}
              disabled={loading}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={[colors.gradientStart, colors.gradientEnd]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.gradientFill}
              >
                <Text style={styles.primaryBtnText}>
                  {loading ? 'Signing In...' : 'Sign In'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            <View style={styles.dividerRow}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>Or sign in with</Text>
              <View style={styles.dividerLine} />
            </View>

            <View style={styles.socialRow}>
              <TouchableOpacity
                style={styles.socialBtn}
                onPress={() => Alert.alert('Coming soon', 'Google sign-in is not connected yet.')}
              >
                <Ionicons name="logo-google" size={18} color={colors.google} />
                <Text style={styles.socialText}>Google</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.socialBtn}
                onPress={() => Alert.alert('Coming soon', 'Facebook sign-in is not connected yet.')}
              >
                <Ionicons name="logo-facebook" size={18} color={colors.facebook} />
                <Text style={styles.socialText}>Facebook</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Footer */}
          <TouchableOpacity
            style={styles.footerLink}
            onPress={() => navigation.navigate('Signup')}
          >
            <Text style={styles.footerText}>
              Don't have an account? <Text style={styles.bold}>Sign Up</Text>
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.pageBackground },
  container: { flex: 1 },
  scrollContent: { flexGrow: 1, paddingBottom: 32 },
  header: {
  paddingHorizontal: 24,
  paddingTop: 12,
  paddingBottom: 20,
  flexDirection: 'row',
  justifyContent: 'space-between',
  alignItems: 'center',
},
logoText: {
  fontSize: 32,
  fontWeight: '800',
  color: colors.textPrimary,
},  card: {
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.card,
    borderTopRightRadius: radius.card,
    marginTop: -18,
    paddingHorizontal: 24,
    paddingTop: 30,
    paddingBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.04,
    shadowRadius: 16,
    elevation: 6,
  },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 24, color: colors.textPrimary },
  field: { marginBottom: spacing.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.label, marginBottom: 8 },
  input: {
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.inputBackground,
    borderRadius: radius.input,
    paddingHorizontal: 16,
    paddingVertical: 14,
    fontSize: 15,
    color: colors.textPrimary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.inputBackground,
    borderRadius: radius.input,
    paddingHorizontal: 16,
  },
  inputFlex: { flex: 1, paddingVertical: 14, fontSize: 15, color: colors.textPrimary },
  primaryBtn: { marginTop: 8, borderRadius: radius.button, overflow: 'hidden' },
  gradientFill: { height: 56, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  dividerRow: { flexDirection: 'row', alignItems: 'center', marginTop: 28, marginBottom: 18 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.divider },
  dividerText: { marginHorizontal: 12, color: colors.dividerText, fontSize: 13 },
  socialRow: { flexDirection: 'row', gap: 12 },
  socialBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.socialBorder,
    borderRadius: radius.input,
    paddingVertical: 13,
  },
  socialText: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
  footerLink: { marginTop: 24, alignItems: 'center' },
  footerText: { color: colors.textSecondary, fontSize: 15 },
  bold: { fontWeight: '700', color: colors.label },
});