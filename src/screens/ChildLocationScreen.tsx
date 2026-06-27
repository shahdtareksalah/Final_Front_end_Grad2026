import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, Modal, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';
import { useGeofence } from '../hooks/useGeofence';
import { OsmLeafletMap } from '../components/OsmLeafletMap';

// Design System Components
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton } from '../components/AppButton';

export function ChildLocationScreen({ navigation, route }: any) {
  const { sendEmergency, linkedChildren, updateChildLocation } = useSafety();

  const childId = route?.params?.childId || (linkedChildren && linkedChildren.length > 0 ? String(linkedChildren[0].id) : 'default-child-id');
  const dependentName = route?.params?.dependentName || linkedChildren.find((c) => String(c.id) === String(childId))?.displayName || 'Dependent';
  const childInfo = linkedChildren.find((c) => String(c.id) === String(childId));

  useEffect(() => {
    // Sync location on mount to make sure database is up to date
    void updateChildLocation().catch(() => {});
  }, []);

  const { data: geofenceData, error: geofenceError, loading: geofenceLoading, refetch } = useGeofence({
    childId,
    pollingIntervalMs: 8000,
  });

  const handleUpdateLocation = async () => {
    try {
      await updateChildLocation();
    } catch (err) {
      console.warn('Failed to update child location via GPS:', err);
    }
    await refetch();
  };

  const [alertDismissed, setAlertDismissed] = useState(false);
  const [lastAlertMessage, setLastAlertMessage] = useState<string | null>(null);

  useEffect(() => {
    if (geofenceData?.safety_status) {
      const { is_safe, alert_message } = geofenceData.safety_status;
      if (!is_safe && alert_message !== lastAlertMessage) {
        setAlertDismissed(false);
        setLastAlertMessage(alert_message);
      } else if (is_safe) {
        setAlertDismissed(false);
        setLastAlertMessage(null);
      }
    }
  }, [geofenceData, lastAlertMessage]);

  const isSafe = geofenceData ? geofenceData.safety_status.is_safe : true;
  const alertMessage = geofenceData?.safety_status.alert_message || '';
  const lastUpdated = geofenceData?.safety_status.last_updated || 'Just now';

  const childCoord = useMemo(() => {
    if (geofenceData?.child_location) {
      return {
        latitude: Number(geofenceData.child_location.lat),
        longitude: Number(geofenceData.child_location.lon),
      };
    }
    return { latitude: 30.0444, longitude: 31.2357 };
  }, [geofenceData]);

  const mapSafeZones = useMemo(() => {
    if (geofenceData?.safe_zone_config) {
      const config = geofenceData.safe_zone_config;
      return [
        {
          id: 'configured-safezone',
          latitude: Number(config.lat),
          longitude: Number(config.lon),
          radius: Number(config.radius),
          name: config.name || 'Safe Zone',
        },
      ];
    }
    return [];
  }, [geofenceData]);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader
        title="Child Location"
        onBack={() => navigation.goBack()}
        rightElement={
          <Ionicons name="shield-checkmark" size={24} color={colors.primary} />
        }
      />

      <View style={styles.statusBar}>
        <View style={styles.statusBarLeft}>
          <Text style={styles.statusLabel}>Current Status</Text>
          <StatusBadge
            type={isSafe ? 'success' : 'danger'}
            label={isSafe ? 'Inside Safe Zone' : 'Outside Safe Zone'}
            style={styles.badge}
          />
        </View>
        <View style={styles.updatedRow}>
          <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.updatedText}>Updated {lastUpdated}</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {geofenceError && (
          <View style={styles.errorBanner}>
            <Ionicons name="warning-outline" size={18} color={colors.error} />
            <Text style={styles.errorText}>{geofenceError}</Text>
          </View>
        )}

        <View style={styles.mapContainer}>
          <OsmLeafletMap
            center={childCoord}
            zoom={14}
            marker={childCoord}
            safeZones={mapSafeZones}
          />

          <View style={styles.dependentIndicator}>
            <Text style={styles.indicatorLabel}>ACTIVE TRACKING</Text>
            <Text style={styles.indicatorName}>{dependentName}</Text>
            <Text style={styles.indicatorDetails}>{childInfo?.subtitle || 'Online Location monitoring'}</Text>
          </View>
        </View>

        <DashboardCard title="Safe Zone Constraints">
          <View style={styles.locationDetailRow}>
            <View style={styles.locationIconBg}>
              <Ionicons name="locate-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.locationDetailText}>
              <Text style={styles.locationName}>
                {geofenceData?.safe_zone_config?.name || 'No Configured Safe Zone'}
              </Text>
              <Text style={styles.locationSub}>
                Configured Radius:{' '}
                {geofenceData?.safe_zone_config?.radius !== undefined
                  ? `${geofenceData.safe_zone_config.radius} meters`
                  : 'No radius constraints'}
              </Text>
            </View>
          </View>
        </DashboardCard>

        <View style={styles.actionsContainer}>
          <AppButton
            title="Update Location Now"
            onPress={() => void handleUpdateLocation()}
            loading={geofenceLoading}
            icon="navigate-outline"
            style={styles.actionBtn}
          />
          <AppButton
            title="Initiate Audio Call"
            variant="outline"
            onPress={() => { }}
            icon="call-outline"
            style={styles.actionBtn}
          />
          <AppButton
            title="Broadcast Emergency Panic"
            variant="danger"
            onPress={() => void sendEmergency('manual')}
            icon="alert-circle-outline"
            style={styles.actionBtn}
          />
        </View>
      </ScrollView>

      <Modal
        visible={!isSafe && !alertDismissed}
        transparent
        animationType="fade"
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Ionicons name="alert-circle" size={48} color={colors.error} />
              <Text style={styles.modalTitle}>Safety Alert!</Text>
            </View>
            <Text style={styles.modalBody}>{alertMessage || 'Child has exited the designated safe zone.'}</Text>
            <TouchableOpacity
              style={styles.modalButton}
              onPress={() => setAlertDismissed(true)}
            >
              <Text style={styles.modalButtonText}>Acknowledge</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  statusBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    backgroundColor: '#E1F0FA',
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  statusBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  badge: {
    paddingVertical: 3,
  },
  updatedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  updatedText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  mapContainer: {
    height: 300,
    backgroundColor: colors.white,
    marginHorizontal: 20,
    marginTop: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    position: 'relative',
  },
  dependentIndicator: {
    position: 'absolute',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    top: 20,
    left: 20,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  indicatorLabel: {
    fontSize: 9,
    fontWeight: '600',
    color: colors.border,
    letterSpacing: 0.5,
  },
  indicatorName: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.white,
    marginTop: 2,
  },
  indicatorDetails: {
    fontSize: 11,
    color: colors.border,
    marginTop: 1,
  },
  locationDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  locationIconBg: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#E1F0FA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationDetailText: {
    flex: 1,
  },
  locationName: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  locationSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actionsContainer: {
    paddingHorizontal: 20,
    marginTop: 12,
    gap: 12,
  },
  actionBtn: {
    width: '100%',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFEBEE',
    padding: 12,
    marginHorizontal: 20,
    marginTop: 15,
    borderRadius: 10,
    gap: 8,
    borderWidth: 1,
    borderColor: '#FFCDD2',
  },
  errorText: {
    fontSize: 13,
    color: colors.error,
    fontWeight: '600',
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 24,
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 5,
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.error,
    marginTop: 8,
  },
  modalBody: {
    fontSize: 15,
    color: colors.textPrimary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 24,
  },
  modalButton: {
    backgroundColor: colors.error,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 10,
    width: '100%',
    alignItems: 'center',
  },
  modalButtonText: {
    color: colors.white,
    fontSize: 15,
    fontWeight: '700',
  },
});
