import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';

// Design System Components
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton } from '../components/AppButton';

export function ChildLocationScreen({ navigation }: any) {
  const { sendEmergency, safeZone, updateChildLocation } = useSafety();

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
          <StatusBadge type="success" label="Inside Safe Zone" style={styles.badge} />
        </View>
        <View style={styles.updatedRow}>
          <Ionicons name="time-outline" size={16} color={colors.textSecondary} />
          <Text style={styles.updatedText}>Updated 2 mins ago</Text>
        </View>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.mapContainer}>
          <View style={styles.safeZoneBorder} />

          <View style={styles.dependentIndicator}>
            <Text style={styles.indicatorLabel}>ACTIVE TRACKING</Text>
            <Text style={styles.indicatorName}>Ahmed Ali</Text>
            <Text style={styles.indicatorDetails}>Age: 8 years</Text>
          </View>

          <View style={[styles.poiCard, styles.poiLeft]}>
            <Ionicons name="home" size={18} color={colors.primary} />
            <Text style={styles.poiText}>Home</Text>
          </View>
          <View style={[styles.poiCard, styles.poiRight]}>
            <Ionicons name="school" size={18} color={colors.primary} />
            <Text style={styles.poiText}>School</Text>
          </View>

          <View style={styles.mapPin}>
            <Ionicons name="location" size={36} color={colors.primary} />
            <View style={styles.pulseDot} />
          </View>
        </View>

        <DashboardCard title="Safe Zone Constraints">
          <View style={styles.locationDetailRow}>
            <View style={styles.locationIconBg}>
              <Ionicons name="locate-outline" size={22} color={colors.primary} />
            </View>
            <View style={styles.locationDetailText}>
              <Text style={styles.locationName}>Al-Mansour School Zone</Text>
              <Text style={styles.locationSub}>
                Configured Radius: {safeZone?.radiusMeters ?? 450} meters
              </Text>
            </View>
          </View>
        </DashboardCard>

        <View style={styles.actionsContainer}>
          <AppButton
            title="Update Location Now"
            onPress={() => void updateChildLocation()}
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
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  safeZoneBorder: {
    position: 'absolute',
    width: 220,
    height: 220,
    borderRadius: 110,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.border,
  },
  dependentIndicator: {
    position: 'absolute',
    backgroundColor: colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    top: 20,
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
  poiCard: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 2,
    elevation: 1,
  },
  poiLeft: { left: 20, top: 120 },
  poiRight: { right: 20, top: 120 },
  poiText: { fontSize: 13, fontWeight: '700', color: colors.textPrimary },
  mapPin: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  pulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginTop: -4,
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
});
