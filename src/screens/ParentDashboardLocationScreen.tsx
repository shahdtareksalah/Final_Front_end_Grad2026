import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';
import { useGeofence } from '../hooks/useGeofence';
import type { NormalizedSafeZone } from '../utils/locationNormalizers';

// Design System Components
import { AppHeader } from '../components/AppHeader';
import { AppButton } from '../components/AppButton';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';

type RootStackParamList = {
  ParentDashboardLocation: { dependentId: string; dependentName: string };
  CreateSafeZone: {
    dependentId: string;
    dependentName: string;
    editMode?: boolean;
    zoneId?: string;
    zoneName?: string;
    radius?: number;
    selectedPoint?: { latitude: number; longitude: number };
  };
};
type Props = NativeStackScreenProps<RootStackParamList, 'ParentDashboardLocation'>;

export function ParentDashboardLocationScreen({ navigation, route }: Props) {
  const { dependentId = '', dependentName = 'Unknown' } = route.params ?? {};
  const [isLoadingZones, setIsLoadingZones] = useState(false);

  const [displayedZones, setDisplayedZones] = useState<NormalizedSafeZone[]>([]);
  const lastFetchedIdRef = useRef<string>('');
  const lastFetchTimeRef = useRef<number>(0);
  const FETCH_THROTTLE_MS = 10_000;

  const {
    safeZones,
    deleteSafeZone,
    fetchSafeZones,
  } = useSafety();

  const { data: geofenceData, loading: geofenceLoading } = useGeofence({
    childId: dependentId,
    pollingIntervalMs: 10000,
  });

  useEffect(() => {
    const childZones = safeZones.filter(
      (z) => !z.dependentId || String(z.dependentId) === String(dependentId),
    );
    setDisplayedZones(childZones);
  }, [safeZones, dependentId]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      const now = Date.now();
      const sameChild = lastFetchedIdRef.current === dependentId;
      const fresh = now - lastFetchTimeRef.current < FETCH_THROTTLE_MS;

      if (!sameChild) {
        setDisplayedZones([]);
      }

      if (sameChild && fresh) return;

      lastFetchedIdRef.current = dependentId;
      lastFetchTimeRef.current = now;

      setIsLoadingZones(true);

      const runFetch = async () => {
        try {
          await fetchSafeZones(dependentId);
        } catch (e) {
          // ignore
        } finally {
          if (!cancelled) setIsLoadingZones(false);
        }
      };
      void runFetch();

      return () => { cancelled = true; };
    }, [dependentId, fetchSafeZones]),
  );

  const handleDeleteZone = useCallback(
    async (zoneId: string) => {
      Alert.alert('Delete Safe Zone', 'Are you sure you want to remove this safe zone?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try { await deleteSafeZone(zoneId); }
            catch (e: any) { Alert.alert('Error', e?.message || 'Failed to delete safe zone'); }
          },
        },
      ]);
    },
    [deleteSafeZone],
  );

  const handleNavigateToCreate = useCallback(
    () => navigation.navigate('CreateSafeZone', { dependentId, dependentName }),
    [navigation, dependentId, dependentName],
  );

  const handleNavigateToEdit = useCallback(
    (zone: NormalizedSafeZone) =>
      navigation.navigate('CreateSafeZone', {
        dependentId, dependentName, editMode: true,
        zoneId: zone.id, zoneName: zone.name, radius: zone.radius,
        selectedPoint: { latitude: zone.latitude, longitude: zone.longitude },
      }),
    [navigation, dependentId, dependentName],
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader 
        title={dependentName} 
        onBack={() => navigation.goBack()}
        rightElement={
          <Ionicons name="shield-checkmark" size={24} color={colors.primary} />
        }
      />

      <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Live Status and Location Updates Card */}
        <DashboardCard style={styles.locationCard}>
          <Text style={styles.cardHeaderTitle}>Last Location Update</Text>
          {geofenceLoading && !geofenceData ? (
            <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 12 }} />
          ) : geofenceData?.child_location ? (
            <View>
              <View style={styles.locationMainRow}>
                <View style={styles.locationPinWrap}>
                  <Ionicons name="location-sharp" size={24} color={colors.primary} />
                </View>
                <View style={styles.locationInfo}>
                  <Text style={styles.locationTitle}>Dependent Coordinates</Text>
                  <Text style={styles.locationCoords}>
                    Lat: {geofenceData.child_location.lat.toFixed(5)}, Lon: {geofenceData.child_location.lon.toFixed(5)}
                  </Text>
                  <Text style={styles.locationTime}>
                    Updated: {new Date(geofenceData.child_location.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </Text>
                </View>
                <StatusBadge
                  type={geofenceData.safety_status.is_safe ? 'success' : 'danger'}
                  label={geofenceData.safety_status.is_safe ? 'Safe' : 'Unsafe'}
                />
              </View>
              {!geofenceData.safety_status.is_safe && (
                <View style={styles.alertMsgContainer}>
                  <Ionicons name="warning" size={16} color={colors.error} />
                  <Text style={styles.alertMsgText}>{geofenceData.safety_status.alert_message}</Text>
                </View>
              )}
            </View>
          ) : (
            <Text style={styles.noLocationText}>No recent location updates found.</Text>
          )}
        </DashboardCard>

        <DashboardCard style={styles.sectionCard}>
          {/* Custom Header Row */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionIconWrap}>
              <Ionicons name="shield-outline" size={20} color={colors.primary} />
            </View>
            <View style={styles.headerTitles}>
              <Text style={styles.sectionTitle}>Safe Alert Zones</Text>
              <Text style={styles.sectionSubtitle}>Virtual fences configured for location boundaries</Text>
            </View>
            <StatusBadge type="info" label={`${displayedZones.length} Total`} />
          </View>

          <AppButton 
            title="Track Live Location" 
            onPress={() => (navigation as any).navigate('ChildLocation', { childId: dependentId })} 
            icon="map-outline"
            style={styles.trackBtn} 
          />

          <AppButton 
            title="Create Safe Zone" 
            onPress={handleNavigateToCreate} 
            icon="add-outline"
            style={styles.createBtn} 
          />

          {isLoadingZones ? (
            <View style={styles.loadingContainer}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.loadingText}>Syncing safe boundaries…</Text>
            </View>
          ) : displayedZones.length === 0 ? (
            <View style={styles.emptyContainer}>
              <Ionicons name="map-outline" size={48} color={colors.textLight} />
              <Text style={styles.emptyText}>No safe boundary zones yet</Text>
              <Text style={styles.emptySub}>Set up safe zone bubbles to receive push alerts when dependents exit them.</Text>
            </View>
          ) : (
            displayedZones.map((zone) => (
              <View key={zone.id} style={styles.zoneRow}>
                <View style={styles.zoneIconWrap}>
                  <Ionicons name="locate-outline" size={18} color={colors.primary} />
                </View>
                <View style={styles.zoneInfo}>
                  <Text style={styles.zoneName}>{zone.name}</Text>
                  {Number.isFinite(zone.radius) && zone.radius > 0 && (
                    <Text style={styles.zoneRadius}>{zone.radius} meters radius</Text>
                  )}
                </View>
                <View style={styles.actions}>
                  <TouchableOpacity
                    style={styles.editBtn}
                    onPress={() => handleNavigateToEdit(zone)}
                    accessibilityLabel="Edit Zone"
                  >
                    <Ionicons name="create-outline" size={16} color={colors.primary} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.deleteBtn}
                    onPress={() => void handleDeleteZone(zone.id)}
                    accessibilityLabel="Delete Zone"
                  >
                    <Ionicons name="trash-outline" size={16} color={colors.emergency} />
                  </TouchableOpacity>
                </View>
              </View>
            ))
          )}
        </DashboardCard>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 40 },
  locationCard: {
    marginTop: 20,
    padding: 20,
  },
  cardHeaderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 14,
  },
  locationMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  locationPinWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationInfo: {
    flex: 1,
  },
  locationTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  locationCoords: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 2,
  },
  locationTime: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  alertMsgContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 10,
    borderRadius: 10,
    marginTop: 12,
    gap: 8,
    borderWidth: 1,
    borderColor: '#FFCDD2',
  },
  alertMsgText: {
    fontSize: 12,
    color: colors.error,
    fontWeight: '600',
    flex: 1,
  },
  noLocationText: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    marginVertical: 12,
  },
  
  // Section Card container
  sectionCard: {
    marginTop: 20,
    padding: 20,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  sectionIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  headerTitles: {
    flex: 1,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  sectionSubtitle: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },

  trackBtn: {
    marginBottom: 10,
    width: '100%',
  },
  createBtn: { 
    marginBottom: 20,
    width: '100%',
  },

  // States
  loadingContainer: {
    alignItems: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  loadingText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 36,
    paddingHorizontal: 20,
    backgroundColor: '#F6FAFD',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  emptyText: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 12,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },

  // Zones rows
  zoneRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 10,
  },
  zoneIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  zoneInfo: {
    flex: 1,
  },
  zoneName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  zoneRadius: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    gap: 12,
  },
  editBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#FFCDD2',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFF5F5',
  },
});