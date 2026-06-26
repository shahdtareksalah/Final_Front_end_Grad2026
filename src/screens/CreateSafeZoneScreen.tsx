import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { OsmLeafletMap } from '../components/OsmLeafletMap';
import { colors } from '../theme/colors';
import { useSafety } from '../context/SafetyContext';
import { apiPost } from '../api/client';
import { normalizeCoordinate } from '../utils/locationNormalizers';

// Design System Components
import { AppButton } from '../components/AppButton';

const DEFAULT_CENTER = { latitude: 30.0444, longitude: 31.2357 };
const MIN_RADIUS = 100;
const MAX_RADIUS = 2000;

export function CreateSafeZoneScreen({ navigation, route }: any) {
  const dependentId = String(route?.params?.dependentId ?? '').trim();
  const dependentName = String(route?.params?.dependentName ?? 'Child').trim();
  const editMode = Boolean(route?.params?.editMode);
  const zoneId = String(route?.params?.zoneId ?? '').trim();
  const initialPoint = normalizeCoordinate(route?.params?.selectedPoint);
  const initialRadius = Number(route?.params?.radius);
  const [zoneName, setZoneName] = useState(String(route?.params?.zoneName ?? ''));
  const [radius, setRadius] = useState(
    Number.isFinite(initialRadius) && initialRadius >= MIN_RADIUS && initialRadius <= MAX_RADIUS
      ? initialRadius
      : 400
  );
  const [selectedPoint, setSelectedPoint] = useState<{ latitude: number; longitude: number } | null>(initialPoint);
  const [saving, setSaving] = useState(false);
  const { updateSafeZone, fetchSafeZones } = useSafety();

  const mapCenter = selectedPoint ?? DEFAULT_CENTER;
  const mapSafeZones = useMemo(
    () =>
      selectedPoint
        ? [
          {
            id: 'new-zone',
            latitude: selectedPoint.latitude,
            longitude: selectedPoint.longitude,
            radius,
            name: zoneName.trim() || 'New Safe Zone',
          },
        ]
        : [],
    [radius, selectedPoint, zoneName]
  );

  const handleSaveSafeZone = async () => {
    if (!dependentId) {
      Alert.alert('Missing Child', 'No dependent was provided for this safe zone.');
      return;
    }
    if (!selectedPoint) {
      Alert.alert('Select Location', 'Long press on the map to place a safe zone center.');
      return;
    }
    const trimmedZoneName = zoneName.trim();
    if (!trimmedZoneName) {
      Alert.alert('Missing Name', 'Please enter a safe zone name.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        dependent_id: String(dependentId),
        zone_name: String(trimmedZoneName),
        lng: Number(selectedPoint.longitude),
        lat: Number(selectedPoint.latitude),
        radius: Number(radius),
      };
      if (editMode) {
        if (!zoneId) {
          throw new Error('Missing safe zone id for update');
        }
        await updateSafeZone(zoneId, payload);
        await fetchSafeZones(dependentId);
        Alert.alert('Success', 'Safe zone updated successfully.');
        navigation.goBack();
        return;
      }

      const { response, data } = await apiPost('/locations/safezone/', payload);
      if (response.ok) {
        await fetchSafeZones(dependentId);
        Alert.alert('Success', 'Safe zone created successfully.');
        navigation.goBack();
        return;
      }
      const message =
        (data && typeof data === 'object'
          ? ((data as { message?: string; detail?: string }).message ||
            (data as { detail?: string }).detail)
          : null) ||
        (typeof data === 'string' ? data : null) ||
        'Failed to create safe zone';
      Alert.alert('Save Failed', String(message));
    } catch (error: any) {
      Alert.alert('Save Failed', error?.message || 'Unable to save safe zone.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.mapContainer}>
        <OsmLeafletMap
          center={mapCenter}
          zoom={selectedPoint ? 13 : 11}
          marker={selectedPoint}
          safeZones={mapSafeZones}
          onPress={(point) => setSelectedPoint(point)}
        />

        <TouchableOpacity 
          style={styles.backButton} 
          onPress={() => navigation.goBack()}
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </TouchableOpacity>

        <View style={styles.floatingCard}>
          <Text style={styles.title}>{editMode ? 'Update Safe Zone' : 'Create Safe Zone'}</Text>
          <Text style={styles.subtitle}>Dependent: {dependentName}</Text>

          <TextInput
            style={styles.input}
            value={zoneName}
            onChangeText={setZoneName}
            placeholder="Zone name (e.g. Home)"
            placeholderTextColor={colors.textLight}
            autoCorrect={false}
          />

          <View style={styles.sliderHeader}>
            <Text style={styles.sliderLabel}>Fence Radius</Text>
            <Text style={styles.sliderValue}>{Math.round(radius)}m</Text>
          </View>
          <Slider
            minimumValue={MIN_RADIUS}
            maximumValue={MAX_RADIUS}
            step={10}
            value={radius}
            onValueChange={setRadius}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={colors.primary}
          />
          <Text style={styles.hint}>Tap on the map above to select the zone center.</Text>

          <AppButton
            title={editMode ? 'Update Zone' : 'Create Safe Zone'}
            onPress={handleSaveSafeZone}
            loading={saving}
            icon="save-outline"
            style={styles.saveBtn}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  mapContainer: { flex: 1 },
  backButton: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 3,
  },
  floatingCard: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 24,
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 4,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  subtitle: {
    fontSize: 13,
    color: colors.textSecondary,
    marginTop: 4,
    marginBottom: 12,
  },
  input: {
    backgroundColor: colors.inputBg,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    color: colors.textPrimary,
    marginBottom: 12,
  },
  sliderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  sliderLabel: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  sliderValue: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  hint: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 6,
    marginBottom: 14,
  },
  saveBtn: {
    width: '100%',
  },
});
