import React, { useEffect, useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, Alert, InteractionManager, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OsmLeafletMap } from '../components/OsmLeafletMap';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';

// Design System Components
import { AppHeader } from '../components/AppHeader';
import { SectionHeader } from '../components/SectionHeader';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton } from '../components/AppButton';
import { EmptyState } from '../components/EmptyState';

const DEFAULT_CENTER = { latitude: 30.0444, longitude: 31.2357 };

function parseChildSubtitle(subtitle: string | undefined) {
  if (!subtitle) return { email: null, trackingOn: false };
  const parts = subtitle.split(' - ');
  const email = parts[0] ?? null;
  const trackingOn = subtitle.toLowerCase().includes('tracking on');
  return { email, trackingOn };
}

export function ParentDashboardScreen({ navigation }: any) {
  const {
    linkedChildren,
    fetchLinkedChildren,
    safeZones,
    fetchSafeZones,
  } = useSafety();

  const [focusCenter, setFocusCenter] = useState<{ latitude: number; longitude: number } | null>(null);
  const [mapReady, setMapReady] = useState(false);

  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => {
      setMapReady(true);
    });
    return () => task.cancel();
  }, []);

  useEffect(() => {
    const load = async () => {
      try {
        await Promise.all([fetchLinkedChildren(), fetchSafeZones()]);
      } catch (error: any) {
        Alert.alert('Error', error?.message || 'Failed to load dashboard data');
      }
    };
    void load();
  }, []);

  const children = linkedChildren;

  const childMarkers = useMemo(
    () =>
      children
        .filter((c) =>
          Boolean(c.coordinate && Number.isFinite(c.coordinate.latitude) && Number.isFinite(c.coordinate.longitude)),
        )
        .map((c) => ({
          latitude: c.coordinate!.latitude,
          longitude: c.coordinate!.longitude,
          label: c.displayName,
        })),
    [children],
  );

  const mapSafeZones = useMemo(
    () =>
      safeZones.map((z) => ({
        id: z.id, latitude: z.latitude, longitude: z.longitude,
        radius: z.radius, name: z.name,
      })),
    [safeZones],
  );

  const mapCenter =
    childMarkers[0] ??
    (safeZones.length > 0
      ? { latitude: safeZones[0].latitude, longitude: safeZones[0].longitude }
      : DEFAULT_CENTER);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader 
        title="Parent Dashboard" 
        onBack={() => navigation.goBack()}
        rightElement={
          <TouchableOpacity 
            style={styles.notifBtn} 
            onPress={() => navigation.navigate('AlertHistory')}
            accessibilityLabel="Notifications"
          >
            <Ionicons name="notifications-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
        }
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Real-time Tracking Map */}
        <SectionHeader title="Real-Time Tracking Map" />
        <DashboardCard style={styles.mapCard}>
          <View style={styles.mapTitleRow}>
            <View style={styles.mapTitleLeft}>
              <Ionicons name="map-outline" size={20} color={colors.primary} />
              <Text style={styles.mapTitle}>Location Feeds</Text>
            </View>
            {childMarkers.length > 0 && (
              <StatusBadge type="success" label={`${childMarkers.length} Active`} />
            )}
          </View>
          <View style={styles.mapWrapper}>
            {mapReady ? (
              <OsmLeafletMap
                center={mapCenter}
                zoom={11}
                markers={childMarkers}
                safeZones={mapSafeZones}
                focusCenter={focusCenter}
              />
            ) : (
              <View style={[StyleSheet.absoluteFill, styles.mapLoading]}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            )}
          </View>
        </DashboardCard>

        {/* Linked Children List */}
        <SectionHeader 
          title="Linked Dependents" 
          actionLabel="Link New" 
          onActionPress={() => navigation.navigate('LinkChild')} 
        />

        {children.length === 0 ? (
          <EmptyState 
            icon="people-outline"
            title="No linked children yet"
            subtitle="Link a child or relative account to monitor their locations and manage safe zone fences."
            actionLabel="Link Dependent"
            onActionPress={() => navigation.navigate('LinkChild')}
          />
        ) : (
          children.map((child) => {
            const { email, trackingOn } = parseChildSubtitle(child.subtitle);
            return (
              <DashboardCard key={child.id} style={styles.childCard}>
                <View style={styles.childRow}>
                  <View style={styles.avatarWrap}>
                    <Text style={styles.avatarText}>
                      {(child.displayName || '?').charAt(0).toUpperCase()}
                    </Text>
                  </View>

                  <View style={styles.childInfo}>
                    <Text style={styles.childName}>{child.displayName}</Text>
                    {email && <Text style={styles.childEmail} numberOfLines={1}>{email}</Text>}
                    <StatusBadge 
                      type={trackingOn ? 'success' : 'danger'} 
                      label={trackingOn ? 'Tracking ON' : 'Tracking OFF'} 
                      style={styles.statusBadge}
                    />
                  </View>

                  <AppButton
                    title="View"
                    onPress={() =>
                      navigation.navigate('ParentDashboardLocation', {
                        dependentId: child.id,
                        dependentName: child.displayName,
                      })
                    }
                    icon="location-sharp"
                    style={styles.viewBtn}
                  />
                </View>
              </DashboardCard>
            );
          })
        )}

        {/* Last Activity Log Section */}
        {children.filter((c) => c.coordinate).length > 0 && (
          <View style={styles.logSection}>
            <SectionHeader title="Last Location Updates" />
            {children
              .filter((c) => c.coordinate)
              .map((child) => (
                <TouchableOpacity
                  key={`log-${child.id}`}
                  style={styles.logEntry}
                  activeOpacity={0.7}
                  onPress={() => {
                    if (child.coordinate) {
                      setFocusCenter({ ...child.coordinate });
                    }
                  }}
                >
                  <View style={styles.logIconWrap}>
                    <Ionicons name="navigate-outline" size={16} color={colors.primary} />
                  </View>
                  <View style={styles.logInfo}>
                    <Text style={styles.logName}>{child.displayName}</Text>
                    <Text style={styles.logCoords}>
                      {child.coordinate!.latitude.toFixed(5)}, {child.coordinate!.longitude.toFixed(5)}
                    </Text>
                  </View>
                  <Ionicons name="locate-outline" size={18} color={colors.textLight} />
                </TouchableOpacity>
              ))}
          </View>
        )}

        {/* Dashboard Quick Actions */}
        <SectionHeader title="Quick Management" />
        <View style={styles.quickRow}>
          <AppButton 
            title="Link Dependent" 
            icon="person-add-outline" 
            onPress={() => navigation.navigate('LinkChild')} 
            style={styles.quickBtn}
          />
          <AppButton 
            title="Alert History" 
            variant="outline" 
            icon="notifications-outline" 
            onPress={() => navigation.navigate('AlertHistory')} 
            style={styles.quickBtn}
          />
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  notifBtn: {
    padding: 6,
  },

  // Map Card
  mapCard: {
    marginTop: 4,
  },
  mapTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  mapTitleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mapTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  mapWrapper: {
    height: 240,
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.border,
  },
  mapLoading: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F0F4F8',
  },

  // Dependent item card
  childCard: {
    marginVertical: 4,
  },
  childRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatarWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: colors.primary,
    fontSize: 18,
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
  childEmail: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  statusBadge: {
    marginTop: 6,
    paddingVertical: 2,
  },
  viewBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
  },

  // Activity logs
  logSection: {
    marginTop: 10,
  },
  logEntry: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.border,
    marginHorizontal: 20,
    marginVertical: 4,
    gap: 10,
  },
  logIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logInfo: {
    flex: 1,
  },
  logName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  logCoords: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },

  // Quick Action row
  quickRow: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    gap: 12,
    marginTop: 8,
  },
  quickBtn: {
    flex: 1,
  },
});