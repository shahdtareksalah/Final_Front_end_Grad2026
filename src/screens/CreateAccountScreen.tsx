import React, { useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TouchableWithoutFeedback,
  Keyboard,
  Alert,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiPost, saveTokens, apiGet } from '../api/client';
import { AuthContext } from '../context/AuthContext';
import { AuthIllustration } from '../components/AuthIllustration';
import { authTheme } from '../theme/authTheme';

const { colors, radius, spacing } = authTheme;

const ROLES = [
  { id: 'visually_impaired', label: 'Visually Impaired', icon: 'eye-off-outline' },
  { id: 'child', label: 'Child', icon: 'happy-outline' },
  { id: 'parent', label: 'Parent', icon: 'people-outline' },
  { id: 'admin', label: 'Admin', icon: 'shield-checkmark-outline' },
] as const;

// Small inline field component — kept local to this file rather than a
// shared Input component, so this screen has zero outside style dependencies.
function FieldInput({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  secureTextEntry,
  rightIcon,
  onRightIconPress,
  autoCapitalize,
}: {
  label: string;
  icon: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
  secureTextEntry?: boolean;
  rightIcon?: string;
  onRightIconPress?: () => void;
  autoCapitalize?: 'none' | 'words' | 'sentences' | 'characters';
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputRow}>
        <Ionicons name={icon as any} size={18} color={colors.label} style={styles.leadingIcon} />
        <TextInput
          style={styles.inputFlex}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          keyboardType={keyboardType}
          secureTextEntry={secureTextEntry}
          autoCapitalize={autoCapitalize}
        />
        {rightIcon && (
          <TouchableOpacity onPress={onRightIconPress} hitSlop={8}>
            <Ionicons name={rightIcon as any} size={20} color={colors.placeholder} />
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export function CreateAccountScreen({ navigation }: any) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [role, setRole] = useState('visually_impaired');

  const [agreed, setAgreed] = useState(false);
  const [loading, setLoading] = useState(false);
  const auth = useContext(AuthContext);

  // Registration logic is unchanged from the original screen.
  const handleRegister = async () => {
    if (!fullName || !email || !phone || !password) {
      Alert.alert('خطأ', 'برجاء ملء جميع البيانات');
      return;
    }
    if (!agreed) {
      Alert.alert('تنبيه', 'يجب الموافقة على الشروط');
      return;
    }

    setLoading(true);
    try {
      const { response, data, url } = await apiPost('/users/register/', {
        full_name: fullName,
        email,
        password,
        phone_number: phone,
        role,
      }, false);
      console.log('Sending request to:', url);

      if (response.ok) {
        if (data && typeof data === 'object') {
          const tokenPayload = data as { access?: string; refresh?: string };
          await saveTokens({ access: tokenPayload.access, refresh: tokenPayload.refresh });
        }
        const { response: meRes, data: meData } = await apiGet('/users/me/');
        if (meRes.ok && meData) {
          auth.setUser(meData as any);
        }
        if (role === 'parent') {
          navigation.navigate('LinkChild');
        } else {
          navigation.navigate('EmergencyContact');
        }
      } else {
        const apiMessage =
          (data && typeof data === 'object' && ('message' in data || 'detail' in data)
            ? String((data as { message?: string; detail?: string }).message || (data as { detail?: string }).detail)
            : null) ||
          (typeof data === 'string' ? data : null) ||
          'حدث خطأ في التسجيل';

        Alert.alert('فشل التسجيل', apiMessage);
      }
    } catch (error: any) {
      Alert.alert('خطأ في الاتصال', error?.message || 'تعذر الاتصال بالخادم');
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
            {/* Header */}
            <View style={styles.header}>
              <Text style={styles.logoText}>trusty.</Text>
              <AuthIllustration size={120} />
            </View>

            {/* Card */}
            <View style={styles.card}>
              <Text style={styles.title}>Create Account</Text>

              <Text style={styles.sectionLabel}>Select Your Role</Text>
              <View style={styles.roleGrid}>
                {ROLES.map(item => {
                  const active = role === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      style={[styles.roleBox, active && styles.roleBoxActive]}
                      onPress={() => setRole(item.id)}
                      activeOpacity={0.85}
                    >
                      <View style={[styles.iconCircle, active && styles.iconCircleActive]}>
                        <Ionicons
                          name={item.icon as any}
                          size={20}
                          color={active ? colors.label : colors.textSecondary}
                        />
                      </View>
                      <Text
                        numberOfLines={1}
                        style={[styles.roleLabel, active && styles.roleLabelActive]}
                      >
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <FieldInput
                label="Full Name"
                icon="person-outline"
                value={fullName}
                onChangeText={setFullName}
                placeholder="Enter your name"
                autoCapitalize="words"
              />

              <FieldInput
                label="Email"
                icon="mail-outline"
                value={email}
                onChangeText={setEmail}
                placeholder="Enter your email"
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <FieldInput
                label="Phone Number"
                icon="call-outline"
                value={phone}
                onChangeText={setPhone}
                placeholder="01xxxxxxxxx"
                keyboardType="phone-pad"
              />

              <FieldInput
                label="Password"
                icon="lock-closed-outline"
                value={password}
                onChangeText={setPassword}
                placeholder="Create a password"
                secureTextEntry={!showPassword}
                rightIcon={showPassword ? 'eye-outline' : 'eye-off-outline'}
                onRightIconPress={() => setShowPassword(v => !v)}
              />

              <TouchableOpacity
                style={styles.checkboxRow}
                onPress={() => setAgreed(!agreed)}
                activeOpacity={0.7}
              >
                <View style={[styles.checkbox, agreed && styles.checkboxChecked]}>
                  {agreed && <Ionicons name="checkmark" size={15} color="#fff" />}
                </View>
                <Text style={styles.termsText}>
                  I agree to the <Text style={styles.link}>Terms of Service</Text>
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.primaryBtn, (!agreed || loading) && styles.primaryBtnDisabled]}
                onPress={handleRegister}
                disabled={!agreed || loading}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={[colors.gradientStart, colors.gradientEnd]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.gradientFill}
                >
                  <Text style={styles.primaryBtnText}>
                    {loading ? 'Creating Account...' : 'Create Account'}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.footerLink} onPress={() => navigation.goBack()}>
              <Text style={styles.footerText}>
                Already have an account? <Text style={styles.bold}>Login</Text>
              </Text>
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
  header: {
    paddingHorizontal: 24,
    paddingTop: 12,
    // قللنا الـ paddingBottom عشان تقرب من الكارت (الـ form)
    paddingBottom: 24, 
    flexDirection: 'row',
    justifyContent: 'space-between',
    // غيرنا دي لـ flex-end عشان الكلمة تنزل لتحت جنب الـ SVG
    alignItems: 'flex-end', 
  },
  logoText: { 
    fontSize: 32, 
    fontWeight: '800', 
    color: colors.textPrimary,
    // ضفنا margin عشان نظبط المسافة الدقيقة بينها وبين الـ form
    marginBottom: 8, 
  },
  card: {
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
  title: { fontSize: 26, fontWeight: '700', marginBottom: 20, color: colors.textPrimary },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.label,
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  roleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: 10,
  },
  roleBox: {
    width: '47%',
    alignItems: 'center',
    paddingVertical: 14,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: '#FBF9FE',
  },
  roleBoxActive: {
    backgroundColor: colors.card,
    borderColor: colors.gradientStart,
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#EFEAF7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  iconCircleActive: { backgroundColor: '#F1E6FA' },
  roleLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textSecondary,
    textAlign: 'center',
  },
  roleLabelActive: { color: colors.label },
  field: { marginBottom: spacing.md },
  label: { fontSize: 14, fontWeight: '600', color: colors.label, marginBottom: 8 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    backgroundColor: colors.inputBackground,
    borderRadius: radius.input,
    paddingHorizontal: 16,
  },
  leadingIcon: { marginRight: 10 },
  inputFlex: { flex: 1, paddingVertical: 14, fontSize: 15, color: colors.textPrimary },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 22,
    gap: 10,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.inputBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: { backgroundColor: colors.gradientStart, borderColor: colors.gradientStart },
  termsText: { fontSize: 14, color: colors.textPrimary, flexShrink: 1 },
  link: { color: colors.label, fontWeight: '700' },
  primaryBtn: { borderRadius: radius.button, overflow: 'hidden' },
  primaryBtnDisabled: { opacity: 0.5 },
  gradientFill: { height: 56, alignItems: 'center', justifyContent: 'center' },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  footerLink: { marginTop: 24, alignItems: 'center' },
  footerText: { color: colors.textSecondary, fontSize: 15 },
  bold: { fontWeight: '700', color: colors.label },
});