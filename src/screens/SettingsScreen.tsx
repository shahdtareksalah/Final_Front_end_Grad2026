import React, { useState, useEffect, useContext } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { DashboardCard } from '../components/DashboardCard';
import { AppButton } from '../components/AppButton';
import { colors } from '../theme/colors';
import type { RootStackParamList } from '../navigation/AppNavigator';
import { AppInput } from '../components/AppInput';
import { AppHeader } from '../components/AppHeader';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSafety } from '../context/SafetyContext';
import { useNotifications } from '../context/NotificationsContext';
import { resetCurrentUserId } from '../context/CallContext';
import { clearTokens } from '../api/client';
import { clearPushTokenMemo } from '../services/notificationService';
import { AuthContext } from '../context/AuthContext';

type Props = { navigation: NativeStackNavigationProp<RootStackParamList, 'Settings'> };

function SettingsRow({
  icon,
  title,
  subtitle,
  onPress,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity style={rowStyles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={rowStyles.iconBg}>{icon}</View>
      <View style={rowStyles.text}>
        <Text style={rowStyles.title}>{title}</Text>
        <Text style={rowStyles.subtitle}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.primary} />
    </TouchableOpacity>
  );
}

const rowStyles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(26, 61, 99, 0.12)',
  },
  iconBg: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  text: { flex: 1 },
  title: { fontSize: 15, fontWeight: '600', color: colors.textPrimary },
  subtitle: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
});

export function SettingsScreen({ navigation }: Props) {
  const auth = useContext(AuthContext);
  const { emergencyPhone, setEmergencyPhone, setSafeZoneFromCurrentLocation, requestLocationPermissions, safeZone, resetSafety } =
    useSafety();
  const { resetNotifications } = useNotifications();
  const [phoneDraft, setPhoneDraft] = useState(emergencyPhone);
  const [zoneName, setZoneName] = useState(safeZone?.name ?? 'Home');
  const [radiusMeters, setRadiusMeters] = useState(String(safeZone?.radiusMeters ?? 400));
  const [loggingOut, setLoggingOut] = useState(false);
  const [isParent, setIsParent] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem('user_profile').then((raw) => {
      if (raw) {
        try {
          const profile = JSON.parse(raw);
          if (profile?.role === 'parent' || profile?.user?.role === 'parent') {
            setIsParent(true);
          }
        } catch { /* ignore */ }
      }
      setLoading(false);
    });
  }, []);

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await Promise.all([
        clearTokens(),
        AsyncStorage.removeItem('user_profile'),
        resetSafety(),
      ]);
      resetNotifications();
      resetCurrentUserId();
      clearPushTokenMemo();
    } catch (_err) {
      // Continue navigation even if partial cache clear fails
    }
    navigation.reset({
      index: 0,
      routes: [{ name: 'Login' }],
    });
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <AppHeader title="Settings" onBack={() => navigation.goBack()} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const isAdmin = auth?.user?.role === 'admin';

  if (!isParent && !isAdmin) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <AppHeader title="Settings" onBack={() => navigation.goBack()} />
        <View style={styles.childContainer}>
          <AppButton
            title={loggingOut ? 'Logging Out...' : 'Logout'}
            variant="outline"
            onPress={() => void handleLogout()}
            disabled={loggingOut}
            icon="log-out-outline"
            style={styles.childLogoutBtn}
            textStyle={{ color: colors.emergency }}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader title="Settings" onBack={() => navigation.goBack()} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.sectionHeader}>
          <Ionicons name="shield-outline" size={18} color={colors.primary} />
          <Text style={styles.sectionLabel}>Dashboards</Text>
        </View>
        <DashboardCard>
          {isAdmin && (
            <SettingsRow
              icon={<Ionicons name="shield-checkmark-outline" size={20} color={colors.primary} />}
              title="Admin Dashboard"
              subtitle="Manage system configurations and users"
              onPress={() => navigation.navigate('AdminDashboard')}
            />
          )}
          <SettingsRow
            icon={<Ionicons name="people-outline" size={20} color={colors.primary} />}
            title="Dashboard"
            subtitle="Monitor linked users and activity logs"
            onPress={() => {
              try {
                navigation.navigate('ParentDashboard');
              } catch {
                navigation.navigate('Dashboard' as any);
              }
            }}
          />
        </DashboardCard>

        <View style={styles.sectionHeader}>
          <Ionicons name="person-outline" size={18} color={colors.primary} />
          <Text style={styles.sectionLabel}>Account Settings</Text>
        </View>
        <DashboardCard>
          <AppInput
            label="Emergency Contact Phone"
            value={phoneDraft}
            onChangeText={setPhoneDraft}
            placeholder="+1 555 0100"
            keyboardType="phone-pad"
            icon="call-outline"
          />
          <AppButton
            title="Save Contact Number"
            onPress={() => void setEmergencyPhone(phoneDraft)}
            style={styles.saveBtn}
          />
          <SettingsRow
            icon={<Ionicons name="notifications-outline" size={20} color={colors.primary} />}
            title="Alert History"
            subtitle="Manage broadcast preferences and past alarms"
            onPress={() => navigation.navigate('AlertHistory')}
          />
          <SettingsRow
            icon={<Ionicons name="lock-closed-outline" size={20} color={colors.primary} />}
            title="Privacy & Security"
            subtitle="Control data storage and tracking preferences"
            onPress={() => { }}
          />
        </DashboardCard>

        <View style={styles.sectionHeader}>
          <Ionicons name="locate-outline" size={18} color={colors.primary} />
          <Text style={styles.sectionLabel}>Safe Zone Settings</Text>
        </View>
        <DashboardCard>
          <AppInput
            label="Zone Label Name"
            value={zoneName}
            onChangeText={setZoneName}
            placeholder="e.g. Home, School"
            icon="home-outline"
          />
          <AppInput
            label="Boundary Radius (meters)"
            value={radiusMeters}
            onChangeText={setRadiusMeters}
            placeholder="400"
            keyboardType="numeric"
            icon="resize-outline"
          />
          <AppButton
            title="Set Zone at Current Location"
            onPress={async () => {
              const granted = await requestLocationPermissions();
              if (!granted) return;
              const parsedRadius = Number(radiusMeters);
              await setSafeZoneFromCurrentLocation(parsedRadius > 0 ? parsedRadius : 400, zoneName || 'Home');
            }}
            variant="secondary"
            style={styles.saveBtn}
          />
          {safeZone && (
            <View style={styles.activeZoneBadge}>
              <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
              <Text style={styles.activeZoneText}>
                Active Zone: {safeZone.name} ({safeZone.radiusMeters}m radius)
              </Text>
            </View>
          )}
        </DashboardCard>

        <View style={styles.sectionHeader}>
          <Ionicons name="help-circle-outline" size={18} color={colors.primary} />
          <Text style={styles.sectionLabel}>Support & Info</Text>
        </View>
        <DashboardCard>
          <SettingsRow
            icon={<Ionicons name="help-circle-outline" size={20} color={colors.primary} />}
            title="Help & Support Center"
            subtitle="View FAQ guides and request developer support"
            onPress={() => { }}
          />
        </DashboardCard>

        <AppButton
          title={loggingOut ? 'Logging Out...' : 'Log Out'}
          variant="outline"
          onPress={() => void handleLogout()}
          disabled={loggingOut}
          icon="log-out-outline"
          style={styles.logoutBtn}
          textStyle={{ color: colors.emergency }}
        />

        <Text style={styles.version}>SmartAid Connected Protection · Version 1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 20,
    marginTop: 24,
    marginBottom: 4,
    gap: 8,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  saveBtn: {
    marginTop: 4,
    marginBottom: 16,
    borderRadius: 10,
  },
  activeZoneBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(26, 61, 99, 0.08)',
    borderRadius: 8,
    padding: 10,
    marginTop: 4,
    gap: 6,
  },
  activeZoneText: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  logoutBtn: {
    marginHorizontal: 20,
    marginTop: 28,
    borderColor: '#FFCDD2',
    backgroundColor: '#FFF5F5',
  },
  version: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    marginTop: 32,
    fontWeight: '500',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  childContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    backgroundColor: colors.background,
  },
  childLogoutBtn: {
    width: '100%',
    borderColor: '#FFCDD2',
    backgroundColor: '#FFF5F5',
  },
});