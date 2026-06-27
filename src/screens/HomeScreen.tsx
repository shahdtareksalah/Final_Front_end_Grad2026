import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import Voice, { SpeechEndEvent, SpeechErrorEvent, SpeechResultsEvent } from '@react-native-voice/voice';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';
import { syncPushTokenToBackend } from '../services/notificationService';
import { useNotifications } from '../context/NotificationsContext';
import { clearTokens, apiGet, apiPost, fetchDashboardStats, type DashboardStatsResponse } from '../api/client';
import { AuthContext } from '../context/AuthContext';
import { normalizeLinkedChildren, type NormalizedLinkedUser } from '../utils/locationNormalizers';

// Design System Components
import { SectionHeader } from '../components/SectionHeader';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';
import { AppButton } from '../components/AppButton';

const { width } = Dimensions.get('window');

type Contact = {
  id: string;
  full_name: string;
  email: string;
  role: string;
  direction: 'parent' | 'dependent';
};

export function HomeScreen({ navigation }: any) {
  const { sendEmergency, linkedChildren, fetchLinkedChildren, emergencyHistory, fetchEmergencyHistory, safeZone } = useSafety();
  const { unreadCount } = useNotifications();
  const [username, setUsername] = useState('Guest');
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const auth = useContext(AuthContext);

  // Admin Dashboard State
  const [adminStats, setAdminStats] = useState<DashboardStatsResponse | null>(null);
  const [adminLinkedUsers, setAdminLinkedUsers] = useState<NormalizedLinkedUser[]>([]);
  const [adminLogs, setAdminLogs] = useState<any[]>([]);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  const fetchAdminData = useCallback(async () => {
    setLoadingAdminData(true);
    try {
      const stats = await fetchDashboardStats();
      setAdminStats(stats);

      const { response: logRes, data: logData } = await apiGet('/emergency/history/');
      if (logRes.ok && Array.isArray(logData)) {
        setAdminLogs(logData);
      }

      const { response: linkRes, data: linkData } = await apiGet('/locations/linked-children/');
      if (linkRes.ok && Array.isArray(linkData)) {
        const normalized = normalizeLinkedChildren(linkData);
        setAdminLinkedUsers(normalized);
      }
    } catch (err) {
      console.warn('Failed to fetch admin dashboard data:', err);
    } finally {
      setLoadingAdminData(false);
    }
  }, []);

  useEffect(() => {
    if (auth?.user?.role === 'admin') {
      void fetchAdminData();
    }
  }, [auth?.user, fetchAdminData]);

  const handleRefreshStats = async () => {
    await fetchAdminData();
    Alert.alert('System Stats Refreshed', 'Dashboard metrics and safety logs have been updated successfully.');
  };

  const [isRecording, setIsRecording] = useState(false);
  const [isProcessingSpeech, setIsProcessingSpeech] = useState(false);
  const [heardPhrase, setHeardPhrase] = useState('');

  const [isParent, setIsParent] = useState(false);
  const [alertMutedLocally, setAlertMutedLocally] = useState(false);

  // Load profile details
  useEffect(() => {
    AsyncStorage.getItem('user_profile').then((raw) => {
      if (raw) {
        try {
          const profile = JSON.parse(raw);
          setUsername(profile?.full_name || profile?.user?.full_name || profile?.email || profile?.user?.email || 'Guest');
          if (profile?.role === 'parent' || profile?.user?.role === 'parent') {
            setIsParent(true);
          }
        } catch { /* ignore */ }
      }
    });
  }, []);

  // Fetch linked children, history, and contacts
  useEffect(() => {
    void fetchLinkedChildren().catch(() => undefined);
    void fetchEmergencyHistory().catch(() => undefined);
    void syncPushTokenToBackend().catch(() => undefined);

    setLoadingContacts(true);
    apiGet('/users/contacts/')
      .then(({ response, data }) => {
        if (response.ok && data && typeof data === 'object') {
          const body = data as { contacts?: Contact[] };
          if (Array.isArray(body.contacts)) {
            setContacts(body.contacts);
          }
        }
      })
      .catch(() => undefined)
      .finally(() => setLoadingContacts(false));
  }, []);

  const handleLogout = useCallback(async () => {
    await clearTokens();
    await AsyncStorage.removeItem('user_profile');
    navigation.reset({ index: 0, routes: [{ name: 'Login' }] });
  }, [navigation]);

  const startQuickCall = () => {
    if (linkedChildren.length === 0) {
      Alert.alert('No Linked User', 'Link a user account from the dashboard before calling.');
      return;
    }

    if (linkedChildren.length > 1) {
      Alert.alert(
        'Choose a User',
        'Multiple users are linked. Open the Dashboard to call a specific user.',
      );
      return;
    }

    navigation.navigate('AudioCall', {
      childId: linkedChildren[0].id,
      callerName: linkedChildren[0].displayName,
      isIncoming: false,
    });
  };

  const latestEmergency = useMemo(() => {
    if (!emergencyHistory || emergencyHistory.length === 0) return null;
    return emergencyHistory[0];
  }, [emergencyHistory]);

  const handleMuteEmergency = async () => {
    setAlertMutedLocally(true);
    if (latestEmergency && typeof latestEmergency === 'object' && 'id' in latestEmergency) {
      try {
        await apiPost(`/emergency/${latestEmergency.id}/resolve/`, undefined);
        void fetchEmergencyHistory();
      } catch (_err) { /* ignore */ }
    }
  };

  const handleCallContact = (contact: Contact) => {
    navigation.navigate('AudioCall', {
      receiverId: contact.id,
      callerName: contact.full_name,
      isIncoming: false,
    });
  };

  // Voice command listeners
  useEffect(() => {
    Voice.onSpeechResults = (event: SpeechResultsEvent) => {
      const transcript = event.value?.[0]?.trim() ?? '';
      setHeardPhrase(transcript || 'No speech detected.');
      if (transcript) {
        runVoiceCommand(transcript).catch(() => undefined);
      }
    };

    Voice.onSpeechError = (event: SpeechErrorEvent) => {
      const message = event.error?.message || 'Could not process speech';
      setHeardPhrase('');
      Alert.alert('Speech processing error', message);
    };

    Voice.onSpeechEnd = (_event: SpeechEndEvent) => {
      setIsRecording(false);
      setIsProcessingSpeech(false);
    };

    return () => {
      Voice.destroy().catch(() => undefined);
      Voice.removeAllListeners();
    };
  }, []);

  const runVoiceCommand = async (rawPhrase: string) => {
    const phrase = rawPhrase.trim().toLowerCase();
    if (!phrase) return;

    if (phrase.includes('open camera')) {
      navigation.navigate('CameraAssistance');
    } else if (phrase.includes('read text')) {
      navigation.navigate('OCR', { autoRead: true });
    } else if (phrase.includes('send help')) {
      await sendEmergency('voice');
    }
  };

  const startRecording = async () => {
    if (isRecording || isProcessingSpeech) return;
    try {
      setHeardPhrase('');
      setIsProcessingSpeech(true);
      setIsRecording(true);
      await Voice.start('en-US');
    } catch (error) {
      setIsRecording(false);
      setIsProcessingSpeech(false);
      const message = error instanceof Error ? error.message : 'Could not start recording';
      Alert.alert('Recording error', message);
    }
  };

  const stopRecording = async () => {
    if (!isRecording) return;
    try {
      setIsProcessingSpeech(true);
      await Voice.stop();
    } catch (error) {
      setIsProcessingSpeech(false);
      setIsRecording(false);
      const message = error instanceof Error ? error.message : 'Could not process speech';
      Alert.alert('Speech processing error', message);
    }
  };

  // Check if system has active critical emergencies in history
  const isEmergencyActive = useMemo(() => {
    if (!emergencyHistory || emergencyHistory.length === 0) return false;
    const latest = emergencyHistory[0];
    if (latest && typeof latest === 'object') {
      return latest.status === 'active';
    }
    return false;
  }, [emergencyHistory]);

  useEffect(() => {
    if (!isEmergencyActive) {
      setAlertMutedLocally(false);
    }
  }, [isEmergencyActive]);

  if (auth?.user?.role === 'admin') {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        {/* Admin Header */}
        <View style={styles.adminHeader}>
          <View>
            <Text style={styles.adminTitle}>Admin Console</Text>
            <Text style={styles.adminSubtitle}>Live System Dashboard</Text>
          </View>
          <TouchableOpacity
            style={styles.adminLogoutBtn}
            onPress={handleLogout}
            accessibilityLabel="Log Out Admin"
            accessibilityRole="button"
          >
            <Ionicons name="log-out-outline" size={24} color={colors.emergency} />
            <Text style={styles.adminLogoutText}>Log Out</Text>
          </TouchableOpacity>
        </View>

        <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* Header Stats Banner */}
          <SectionHeader title="System Metrics" />
          <View style={styles.statsBanner}>
            <View style={styles.statCard}>
              <Ionicons name="people" size={24} color={colors.primary} />
              <Text style={styles.statVal}>{adminStats?.total_users ?? 0}</Text>
              <Text style={styles.statLbl}>Active Users</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="shield-checkmark" size={24} color={colors.primary} />
              <Text style={styles.statVal}>{adminStats?.children_monitored ?? 0}</Text>
              <Text style={styles.statLbl}>Dependents</Text>
            </View>
            <View style={styles.statCard}>
              <Ionicons name="warning" size={24} color={colors.primary} />
              <Text style={styles.statVal}>{adminStats?.emergency_cases ?? 0}</Text>
              <Text style={styles.statLbl}>Emergency Cases</Text>
            </View>
          </View>

          {/* User Management / Connected Devices Section */}
          <SectionHeader title="Linked Users / Connected Devices" />
          <DashboardCard style={styles.adminCard}>
            {loadingAdminData ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 12 }} />
            ) : adminLinkedUsers.length > 0 ? (
              adminLinkedUsers.map((user) => (
                <View key={user.id} style={styles.userRow}>
                  <View style={styles.userInfo}>
                    <Text style={styles.userName}>{user.displayName}</Text>
                    <Text style={styles.userEmail}>{user.subtitle}</Text>
                    {user.coordinate && (
                      <Text style={styles.userCoords}>
                        Coords: {user.coordinate.latitude.toFixed(4)}, {user.coordinate.longitude.toFixed(4)}
                      </Text>
                    )}
                  </View>
                  <View style={styles.userMeta}>
                    <StatusBadge
                      type={user.trackingEnabled ? 'success' : 'danger'}
                      label={user.trackingEnabled ? 'Active' : 'Inactive'}
                    />
                  </View>
                </View>
              ))
            ) : (
              <Text style={styles.emptyText}>No linked users connected.</Text>
            )}
          </DashboardCard>

          {/* System Monitors / Safety Logs */}
          <SectionHeader title="Live System Safety Logs" />
          <DashboardCard style={styles.adminCard}>
            {loadingAdminData ? (
              <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 12 }} />
            ) : adminLogs.length > 0 ? (
              adminLogs.slice(0, 5).map((log, index) => {
                const dateStr = log.created_at ? new Date(log.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now';
                return (
                  <View key={log.id || index} style={styles.logRow}>
                    <Text style={styles.logTime}>{dateStr}</Text>
                    <Text style={styles.logMsg}>{log.message || `Alert type: ${log.alert_type || 'Unknown'}`}</Text>
                  </View>
                );
              })
            ) : (
              <Text style={styles.emptyText}>No safety logs available.</Text>
            )}
          </DashboardCard>

          {/* Quick Action Grid */}
          <SectionHeader title="Quick Actions" />
          <View style={styles.grid}>
            <TouchableOpacity style={styles.gridItem} onPress={handleRefreshStats} disabled={loadingAdminData}>
              <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
                {loadingAdminData ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Ionicons name="refresh-outline" size={24} color={colors.primary} />
                )}
              </View>
              <Text style={styles.gridLabel}>Refresh Stats</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.gridItem} onPress={() => navigation.navigate('LinkUser')}>
              <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
                <Ionicons name="shield-outline" size={24} color={colors.primary} />
              </View>
              <Text style={styles.gridLabel}>Manage Safe Zones</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.gridItem} onPress={() => Alert.alert('Broadcast', 'Global broadcast system is running on background.')}>
              <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
                <Ionicons name="megaphone-outline" size={24} color={colors.primary} />
              </View>
              <Text style={styles.gridLabel}>Broadcast Alert</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      {/* Premium Top Bar */}
      <View style={styles.header}>
        <View>
          <Text style={styles.brand}>SmartAid</Text>
          <Text style={styles.tagline}>Connected Protection</Text>
        </View>
        <View style={styles.headerRight}>
          <TouchableOpacity
            style={styles.notifButton}
            onPress={() => navigation.navigate('Notifications')}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={24} color={colors.textPrimary} />
            {unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{unreadCount > 99 ? '99+' : unreadCount}</Text>
              </View>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.profileButton}
            onPress={() => navigation.navigate('Settings')}
            accessibilityLabel="Settings"
          >
            <Ionicons name="person-circle-outline" size={36} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >

        {/* Safety Status Hero Card */}
        <DashboardCard style={isEmergencyActive ? styles.heroCardEmergency : styles.heroCard}>
          <View style={styles.heroHeader}>
            <Text style={[styles.heroGreeting, isEmergencyActive && styles.heroTextWhite]}>
              Hi, {username.split(' ')[0]}
            </Text>
            <StatusBadge
              type={isEmergencyActive ? 'danger' : 'success'}
              label={isEmergencyActive ? 'ALERT ACTIVE' : 'You Are Safe'}
            />
          </View>
          <Text style={[styles.heroStatusText, isEmergencyActive && styles.heroTextWhite]}>
            {isEmergencyActive
              ? 'An emergency alert was recently broadcasted. Contact family immediately.'
              : 'All linked users are currently in safe areas. SmartAid background tracking is active.'}
          </Text>
          {isParent ? (
            (isEmergencyActive && !alertMutedLocally) ? (
              <AppButton
                title="Mute Emergency"
                variant="danger"
                onPress={handleMuteEmergency}
                icon="volume-mute-outline"
                style={styles.heroPanicBtn}
              />
            ) : (
              <AppButton
                title="Call Child"
                variant="primary"
                onPress={startQuickCall}
                icon="call-outline"
                style={styles.heroPanicBtn}
              />
            )
          ) : (
            <AppButton
              title={isEmergencyActive ? "Mute Emergency" : "Trigger Emergency"}
              variant="danger"
              onPress={() => sendEmergency('manual')}
              icon="warning-outline"
              style={styles.heroPanicBtn}
            />
          )}
        </DashboardCard>

        {/* Dependents Location Tracker */}
        {isParent && (
          <>
            <SectionHeader
              title="Linked Dependents"
              actionLabel="Manage"
              onActionPress={() => navigation.navigate('LinkUser')}
            />

            {linkedChildren && linkedChildren.length > 0 ? (
              <>
                {linkedChildren.map((child) => (
                  <DashboardCard
                    key={child.id}
                    onPress={() => navigation.navigate('ParentDashboardLocation', { dependentId: child.id, dependentName: child.displayName })}
                    style={styles.childCard}
                  >
                    <View style={styles.childRow}>
                      <View style={styles.childAvatar}>
                        <Text style={styles.avatarText}>
                          {(child.displayName || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={styles.childInfo}>
                        <Text style={styles.childName}>{child.displayName}</Text>
                        <Text style={styles.childStatus}>
                          {child.coordinate ? 'Online tracking' : 'No recent coords'}
                        </Text>
                      </View>
                      <StatusBadge
                        type={
                          child.isSafe === false
                            ? 'danger'
                            : child.isSafe === true
                            ? 'success'
                            : 'info'
                        }
                        label={
                          child.isSafe === false
                            ? 'Outside Zone'
                            : child.isSafe === true
                            ? 'Inside Zone'
                            : 'No Data'
                        }
                      />
                    </View>
                  </DashboardCard>
                ))}
                {isParent && (
                  <DashboardCard
                    onPress={() => {
                      try {
                        navigation.navigate('ParentDashboard');
                      } catch {
                        navigation.navigate('Dashboard' as any);
                      }
                    }}
                    style={styles.childCard}
                  >
                    <View style={styles.childRow}>
                      <View style={[styles.childAvatar, { backgroundColor: colors.primary }]}>
                        <Ionicons name="people-outline" size={20} color={colors.white} />
                      </View>
                      <View style={styles.childInfo}>
                        <Text style={styles.childName}>Parent Dashboard</Text>
                        <Text style={styles.childStatus}>Manage boundaries & view logs</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={colors.primary} />
                    </View>
                  </DashboardCard>
                )}
              </>
            ) : (
              <>
                <EmptyState
                  icon="people-outline"
                  title="No Dependents Linked"
                  subtitle="Link accounts of children or visually impaired relatives to monitor location & receive automatic boundary exit warnings."
                  actionLabel="Link User"
                  onActionPress={() => navigation.navigate('LinkUser')}
                />
                {isParent && (
                  <DashboardCard
                    onPress={() => {
                      try {
                        navigation.navigate('ParentDashboard');
                      } catch {
                        navigation.navigate('Dashboard' as any);
                      }
                    }}
                    style={styles.childCard}
                  >
                    <View style={styles.childRow}>
                      <View style={[styles.childAvatar, { backgroundColor: colors.primary }]}>
                        <Ionicons name="people-outline" size={20} color={colors.white} />
                      </View>
                      <View style={styles.childInfo}>
                        <Text style={styles.childName}>Parent Dashboard</Text>
                        <Text style={styles.childStatus}>Manage boundaries & view logs</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={colors.primary} />
                    </View>
                  </DashboardCard>
                )}
              </>
            )}
          </>
        )}

        {/* Last Known Location Card
        {!isParent && linkedChildren && linkedChildren.length > 0 && (
          <DashboardCard title="Last Known Location">
            <View style={styles.locationContainer}>
              <View style={styles.locationPinRow}>
                <Ionicons name="location-sharp" size={24} color={colors.primary} />
                <View style={styles.locationTextWrapper}>
                  <Text style={styles.locationName}>Al-Mansour School Zone</Text>
                  <Text style={styles.locationCoords}>Ahmed Ali · Last updated: 2 mins ago</Text>
                </View>
              </View>
              <AppButton
                title="View on Map"
                variant="outline"
                icon="map-outline"
                onPress={() => navigation.navigate('ChildLocation')}
                style={styles.locationMapBtn}
              />
            </View>
          </DashboardCard>
        )} */}

        {/* Services & Quick Actions Grid */}
        <SectionHeader title="Quick Services" />
        <View style={styles.grid}>
          <TouchableOpacity
            style={styles.gridItem}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('CameraAssistance')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
              <Ionicons name="hardware-chip-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.gridLabel}>AI Camera</Text>
            <Text style={styles.gridSub}>Live assistant</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.gridItem}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('OCR', { autoRead: true })}
          >
            <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
              <Ionicons name="scan-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.gridLabel}>Scan Text</Text>
            <Text style={styles.gridSub}>Read aloud</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.gridItem}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Contacts')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
              <Ionicons name="people-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.gridLabel}>Contacts</Text>
            <Text style={styles.gridSub}>Quick call</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.gridItem}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('VoiceTest')}
          >
            <View style={[styles.gridIconBg, { backgroundColor: '#E1F0FA' }]}>
              <Ionicons name="mic-outline" size={28} color={colors.primary} />
            </View>
            <Text style={styles.gridLabel}>Voice Assist</Text>
            <Text style={styles.gridSub}>Audio setup</Text>
          </TouchableOpacity>
        </View>

        {/* Emergency Contacts Summary */}
        <SectionHeader
          title="Emergency Contacts"
          actionLabel="View All"
          onActionPress={() => navigation.navigate('Contacts')}
        />
        {loadingContacts ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 12 }} />
        ) : contacts && contacts.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.contactsScroll}
          >
            {contacts.map((contact) => (
              <TouchableOpacity
                key={contact.id}
                style={styles.contactItem}
                onPress={() => handleCallContact(contact)}
                activeOpacity={0.7}
              >
                <View style={styles.contactAvatar}>
                  <Text style={styles.contactAvatarText}>
                    {(contact.full_name || '?').charAt(0).toUpperCase()}
                  </Text>
                  <View style={styles.contactCallBadge}>
                    <Ionicons name="call" size={10} color={colors.white} />
                  </View>
                </View>
                <Text style={styles.contactName} numberOfLines={1}>{contact.full_name.split(' ')[0]}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        ) : (
          <Text style={styles.emptyContactsText}>No contacts. Add contacts from dashboard screen.</Text>
        )}

        {/* Recent Alerts History */}
        {isParent && (
          <>
            <SectionHeader
              title="Recent Alerts"
              actionLabel="View History"
              onActionPress={() => navigation.navigate('AlertHistory')}
            />
            {emergencyHistory && emergencyHistory.length > 0 ? (
              <View style={styles.alertsContainer}>
                {emergencyHistory.slice(0, 2).map((alert, index) => {
                  const isActive = alert.status === 'active';
                  return (
                    <DashboardCard
                      key={index}
                      style={StyleSheet.flatten([
                        styles.alertItem,
                        isActive
                          ? { backgroundColor: '#FFF5F5', borderColor: '#FFCDD2' }
                          : { backgroundColor: '#F4F8FA', borderColor: 'rgba(26, 61, 99, 0.12)' }
                      ])}
                    >
                      <View style={styles.alertRow}>
                        <View style={[
                          styles.alertIconWrapper,
                          { backgroundColor: isActive ? '#FFEBEE' : '#E8F5E9' }
                        ]}>
                          <Ionicons
                            name={isActive ? "warning" : "checkmark-circle"}
                            size={20}
                            color={isActive ? colors.emergency : colors.success}
                          />
                        </View>
                        <View style={styles.alertContent}>
                          <Text style={styles.alertTitle}>
                            {isActive ? "Emergency Panic Triggered" : "Emergency Resolved"}
                          </Text>
                          <Text style={styles.alertTime}>
                            {alert.created_at ? new Date(String(alert.created_at)).toLocaleString() : 'Just now'}
                          </Text>
                        </View>
                        <StatusBadge
                          type={isActive ? "danger" : "success"}
                          label={isActive ? "ALERT ACTIVE" : (alert.status === 'resolved' ? "RESOLVED" : "SAFE")}
                        />
                      </View>
                    </DashboardCard>
                  );
                })}
              </View>
            ) : (
              <EmptyState
                icon="shield-checkmark-outline"
                title="Safe and Clear"
                subtitle="No critical boundary warnings or manually triggered panic alarms are active on your profile."
              />
            )}
          </>
        )}

        {/* Quick Tip */}
        <View style={styles.tipCard}>
          <Ionicons name="bulb-outline" size={24} color="#FF9800" />
          <Text style={styles.tipText}>
            Tip: Press the red emergency button at any time to instantly notify all linked emergency contacts.
          </Text>
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  adminHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  adminTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: -0.5,
  },
  adminSubtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  adminLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.emergency,
  },
  adminLogoutText: {
    color: colors.emergency,
    fontSize: 13,
    fontWeight: '700',
  },
  statsBanner: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 16,
  },
  statCard: {
    flex: 1,
    backgroundColor: colors.cardLight || '#F4F8FA',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
  },
  statVal: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 8,
  },
  statLbl: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 4,
    fontWeight: '600',
  },
  adminCard: {
    marginHorizontal: 20,
    paddingVertical: 8,
    marginBottom: 16,
  },
  userRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  userEmail: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  userCoords: {
    fontSize: 11,
    color: colors.primary,
    marginTop: 4,
    fontWeight: '600',
  },
  userMeta: {
    alignItems: 'flex-end',
    gap: 4,
  },
  userRole: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  logRow: {
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
    marginBottom: 8,
    backgroundColor: 'rgba(0,0,0,0.02)',
  },
  logTime: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  logMsg: {
    fontSize: 13,
    color: colors.textPrimary,
    marginTop: 2,
  },
  emptyText: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: colors.textSecondary,
    fontSize: 14,
    textAlign: 'center',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.white,
  },
  brand: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: -0.5,
  },
  tagline: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
    fontWeight: '500',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  notifButton: {
    padding: 6,
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: colors.emergency,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  profileButton: {
    padding: 2,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingVertical: 12, paddingBottom: 40 },
  // Safety Status Hero Card
  heroCard: {
    backgroundColor: colors.cardDark,
    borderColor: 'transparent',
    borderWidth: 1,
    padding: 20,
  },
  heroCardEmergency: {
    backgroundColor: colors.emergency,
    borderColor: 'transparent',
    padding: 20,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroGreeting: {
    fontSize: 20,
    fontWeight: '800',
    color: colors.white,
  },
  heroTextWhite: {
    color: '#FFFFFF',
  },
  heroStatusText: {
    fontSize: 14,
    color: 'rgba(255, 255, 255, 0.85)',
    lineHeight: 20,
    marginVertical: 14,
  },
  heroPanicBtn: {
    marginTop: 4,
    borderRadius: 10,
  },

  // Dependents tracker
  childCard: {
    marginVertical: 4,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  childAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
  childInfo: {
    flex: 1,
  },
  childName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  childStatus: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Last location
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  locationPinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 10,
  },
  locationTextWrapper: {
    flex: 1,
  },
  locationName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  locationCoords: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  locationMapBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },

  // Grid Actions
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    gap: 12,
    marginBottom: 10,
  },
  gridItem: {
    flex: 1,
    minWidth: (width - 52) / 2,
    backgroundColor: colors.cardLight,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  gridIconBg: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  gridLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  gridSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Contacts Summary
  contactsScroll: {
    paddingLeft: 20,
    paddingRight: 8,
    marginVertical: 4,
  },
  contactItem: {
    alignItems: 'center',
    marginRight: 18,
    width: 65,
  },
  contactAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    position: 'relative',
  },
  contactAvatarText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
  },
  contactCallBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: colors.success,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactName: {
    fontSize: 12,
    fontWeight: '600',
    color: colors.textPrimary,
    textAlign: 'center',
  },
  emptyContactsText: {
    marginHorizontal: 20,
    color: colors.textSecondary,
    fontSize: 13,
  },

  // Alerts
  alertsContainer: {
    gap: 4,
  },
  alertItem: {
    marginVertical: 4,
  },
  alertRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  alertIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFEBEE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertContent: {
    flex: 1,
  },
  alertTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  alertTime: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Tip
  tipCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFF8E1',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FFE082',
    padding: 14,
    marginHorizontal: 20,
    marginTop: 20,
    marginBottom: 10,
  },
  tipText: {
    flex: 1,
    fontSize: 13,
    color: colors.textSecondary,
    lineHeight: 18,
  },
});;
