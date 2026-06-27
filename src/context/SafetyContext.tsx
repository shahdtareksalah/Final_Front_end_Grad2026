import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, useRef } from 'react';
import * as TaskManager from 'expo-task-manager';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { triggerEmergencyAlert, type EmergencyTrigger } from '../services/alertService';
import { apiDelete, apiGet, apiPost, API_BASE_URL, getStoredTokens } from '../api/client';
import {
  loadEmergencyContactPhone,
  loadSafeZone,
  saveEmergencyContactPhone,
  saveSafeZone,
  type SafeZone,
} from '../services/safeZoneService';
import {
  normalizeChildLocation,
  normalizeLinkedChildren,
  normalizeSafeZones,
  type Coordinate,
  type NormalizedLinkedUser,
  type NormalizedSafeZone,
} from '../utils/locationNormalizers';

const LOCATION_TASK_NAME = 'smartaid-background-location';

type SafetyContextValue = {
  safeZone: SafeZone | null;
  safeZones: NormalizedSafeZone[];
  linkedUsers: NormalizedLinkedUser[];
  linkedChildren: NormalizedLinkedUser[]; // Alias for backward compatibility
  userLocation: Coordinate | null;
  childLocation: Coordinate | null; // Alias for backward compatibility
  emergencyHistory: Array<Record<string, unknown>>;
  emergencyPhone: string;
  setEmergencyPhone: (phone: string) => Promise<void>;
  setSafeZoneFromCurrentLocation: (radiusMeters: number, name: string) => Promise<void>;
  fetchSafeZones: (childId?: string) => Promise<void>;
  fetchLinkedUsers: (force?: boolean) => Promise<void>;
  fetchLinkedChildren: (force?: boolean) => Promise<void>; // Alias
  deleteSafeZone: (zoneId: string) => Promise<void>;
  updateSafeZone: (zoneId: string, payload: Record<string, unknown>) => Promise<void>;
  linkUser: (userIdentifier: string) => Promise<void>;
  linkChild: (childIdentifier: string) => Promise<void>; // Alias
  fetchUserLocation: (userId: string) => Promise<void>;
  fetchChildLocation: (childId: string) => Promise<void>; // Alias
  updateUserLocation: () => Promise<void>;
  updateChildLocation: () => Promise<void>; // Alias
  fetchEmergencyHistory: () => Promise<void>;
  requestLocationPermissions: () => Promise<boolean>;
  sendEmergency: (trigger: EmergencyTrigger) => Promise<void>;
  resetSafety: () => Promise<void>;
};

const SafetyContext = createContext<SafetyContextValue | undefined>(undefined);

let zoneSnapshot: SafeZone | null = null;
let emergencyPhoneSnapshot = '';

function distanceInMeters(from: Location.LocationObjectCoords, zone: SafeZone) {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRadians(zone.latitude - from.latitude);
  const dLon = toRadians(zone.longitude - from.longitude);
  const lat1 = toRadians(from.latitude);
  const lat2 = toRadians(zone.latitude);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadius * c;
}

TaskManager.defineTask(LOCATION_TASK_NAME, async ({ data, error }) => {
  if (error || !data) {
    return;
  }

  const locations = (data as { locations?: Location.LocationObject[] }).locations;
  const latest = locations?.[0]?.coords;
  if (!latest) {
    return;
  }

  console.log(`[GPS-TRACK] Background Location Task triggered: Lat: ${latest.latitude}, Lon: ${latest.longitude}`);

  try {
    const profileString = await AsyncStorage.getItem('user_profile');
    let childId = '';
    if (profileString) {
      const profile = JSON.parse(profileString);
      childId = profile.id || profile._id || '';
    }

    if (childId) {
      console.log(`[GPS-TRACK] Posting location update to backend for Child ID: ${childId}...`);
      const { response, data: resData } = await apiPost('/locations/geofence/check/', {
        child_id: childId,
        lat: latest.latitude,
        lon: latest.longitude,
      });

      console.log(`[GPS-TRACK] Backend Check Status: ${response.status}`, JSON.stringify(resData));

      if (response.ok && resData && typeof resData === 'object') {
        const safetyStatus = (resData as any).safety_status;
        if (safetyStatus && safetyStatus.is_safe === false) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: '⚠️ Geofence Breach Warning',
              body: safetyStatus.alert_message || 'You have left your designated safe zone!',
            },
            trigger: null,
          });
        }
      }
    } else {
      console.log('[GPS-TRACK] Warning: No childId found in user_profile.');
    }
  } catch (err) {
    console.log('[GPS-TRACK] Background geofence update failed:', err);
  }
});

async function ensureBackgroundUpdatesStarted() {
  const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
  if (started) {
    return;
  }

  await Location.startLocationUpdatesAsync(LOCATION_TASK_NAME, {
    accuracy: Location.Accuracy.Balanced,
    timeInterval: 10000, // 10 seconds interval as required
    distanceInterval: 5,
    showsBackgroundLocationIndicator: true,
    foregroundService: {
      notificationTitle: 'SmartAid tracking active',
      notificationBody: 'Monitoring safe zone in the background.',
    },
  });
}

export function SafetyProvider({ children }: { children: React.ReactNode }) {
  const lastFetchTime = useRef(0);
  const [safeZone, setSafeZone] = useState<SafeZone | null>(null);
  const [safeZones, setSafeZones] = useState<NormalizedSafeZone[]>([]);
  const [linkedUsers, setLinkedUsers] = useState<NormalizedLinkedUser[]>([]);
  const [userLocation, setUserLocation] = useState<Coordinate | null>(null);
  const [emergencyHistory, setEmergencyHistory] = useState<Array<Record<string, unknown>>>([]);
  const [emergencyPhone, setEmergencyPhoneState] = useState('');

  useEffect(() => {
    let foregroundIntervalId: NodeJS.Timeout | null = null;

    void (async () => {
      await Notifications.requestPermissionsAsync();
      const [storedZone, storedPhone, profileString] = await Promise.all([
        loadSafeZone(),
        loadEmergencyContactPhone(),
        AsyncStorage.getItem('user_profile'),
      ]);

      let isChild = false;
      let childId = '';
      if (profileString) {
        const profile = JSON.parse(profileString);
        isChild = profile.role === 'visually_impaired' || profile.role === 'child';
        childId = profile.id || profile._id || '';
      }

      if (storedZone) {
        setSafeZone(storedZone);
        zoneSnapshot = storedZone;
      }
      if (storedPhone) {
        setEmergencyPhoneState(storedPhone);
        emergencyPhoneSnapshot = storedPhone;
      }

      if (isChild && childId) {
        console.log('[GPS-TRACK] Child account detected. Requesting permissions and starting tracking...');
        
        // Request foreground permission
        const fg = await Location.requestForegroundPermissionsAsync();
        if (fg.status === 'granted') {
          console.log('[GPS-TRACK] Foreground location permission GRANTED.');
          
          // Setup foreground periodic location tracker (10 seconds)
          foregroundIntervalId = setInterval(async () => {
            try {
              const current = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Balanced,
              });
              console.log(`[GPS-TRACK] Foreground GPS update: Lat: ${current.coords.latitude}, Lon: ${current.coords.longitude}`);
              
              const { response, data: resData } = await apiPost('/locations/geofence/check/', {
                child_id: childId,
                lat: current.coords.latitude,
                lon: current.coords.longitude,
              });
              console.log(`[GPS-TRACK] Foreground GPS check status: ${response.status}`, JSON.stringify(resData));
            } catch (err) {
              console.log('[GPS-TRACK] Foreground GPS check failed:', err);
            }
          }, 10000);

          // Request background permission
          const bg = await Location.requestBackgroundPermissionsAsync();
          if (bg.status === 'granted') {
            console.log('[GPS-TRACK] Background location permission GRANTED. Starting background task...');
            await ensureBackgroundUpdatesStarted();
          } else {
            console.log('[GPS-TRACK] Background location permission DENIED/Not granted.');
          }
        } else {
          console.log('[GPS-TRACK] Foreground location permission DENIED.');
        }
      }

      await Promise.allSettled([
        fetchSafeZonesInternal(),
        fetchEmergencyHistoryInternal(),
        fetchLinkedUsersInternal(),
      ]);
    })();

    return () => {
      if (foregroundIntervalId) {
        clearInterval(foregroundIntervalId);
      }
    };
  }, []);

  const fetchSafeZonesInternal = async (childId?: string) => {
    const url = childId
      ? `/locations/safezone/?child_id=${childId}`
      : '/locations/safezone/';
    const { response, data } = await apiGet(url);
    if (response.ok && Array.isArray(data)) {
      setSafeZones(normalizeSafeZones(data));
      return;
    }
    setSafeZones([]);
  };

  const fetchEmergencyHistoryInternal = async () => {
    const { response, data } = await apiGet('/emergency/history/');
    if (response.ok && Array.isArray(data)) {
      setEmergencyHistory(data as Array<Record<string, unknown>>);
    }
  };

  const fetchLinkedUsersInternal = async (force = false) => {
    const now = Date.now();
    if (!force && now - lastFetchTime.current < 30000) {
      return; // Use cached data if fetched within the last 30 seconds
    }

    const { response, data } = await apiGet('/locations/linked-children/');
    if (!response.ok || !Array.isArray(data)) {
      setLinkedUsers([]);
      return;
    }

    const normalized = normalizeLinkedChildren(data);

    // Set children immediately so the UI isn't blank while we fetch locations
    setLinkedUsers(normalized);

    // Now batch-fetch the last location for every child in parallel using Promise.all
    const locationResults = await Promise.all(
      normalized.map(async (child) => {
        try {
          const { response: locRes, data: locData } = await apiGet(
            `/locations/location/child/${child.id}/`
          );
          if (!locRes.ok) return { childId: child.id, coordinate: null, isSafe: null };
          const coordinate = normalizeChildLocation(locData);
          const isSafe = locData && typeof locData === 'object' && 'is_safe' in locData ? (locData as any).is_safe : null;
          return { childId: child.id, coordinate, isSafe };
        } catch (error) {
          return { childId: child.id, coordinate: null, isSafe: null };
        }
      })
    );

    // Merge freshly-fetched coordinates and safety status into children without clearing existing ones
    setLinkedUsers((prev) => {
      const dataMap = new Map<string, { coordinate: Coordinate | null; isSafe: boolean | null }>();
      for (const result of locationResults) {
        dataMap.set(result.childId, { coordinate: result.coordinate, isSafe: result.isSafe });
      }
      return prev.map((child) => {
        const fresh = dataMap.get(child.id);
        if (fresh) {
          return { 
            ...child, 
            coordinate: fresh.coordinate || child.coordinate,
            isSafe: fresh.isSafe !== null ? fresh.isSafe : child.isSafe 
          };
        }
        return child;
      });
    });

    lastFetchTime.current = Date.now();
  };

  const requestLocationPermissions = async () => {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') {
      return false;
    }
    const bg = await Location.requestBackgroundPermissionsAsync();
    return bg.status === 'granted';
  };

  const setEmergencyPhone = async (phone: string) => {
    setEmergencyPhoneState(phone);
    emergencyPhoneSnapshot = phone;
    await saveEmergencyContactPhone(phone);
  };

  const setSafeZoneFromCurrentLocation = async (radiusMeters: number, name: string) => {
    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const zone: SafeZone = {
      latitude: current.coords.latitude,
      longitude: current.coords.longitude,
      radiusMeters,
      name,
    };
    setSafeZone(zone);
    zoneSnapshot = zone;
    await saveSafeZone(zone);
    await ensureBackgroundUpdatesStarted();

    const { response } = await apiPost('/locations/safezone/', {
      zone_name: name,
      lng: zone.longitude,
      lat: zone.latitude,
      radius: radiusMeters,
    });
    if (response.ok) {
      await fetchSafeZonesInternal();
    }
  };

  const fetchSafeZones = async (childId?: string) => {
    await fetchSafeZonesInternal(childId);
  };

  const fetchLinkedUsers = async (force = false) => {
    await fetchLinkedUsersInternal(force);
  };
  const fetchLinkedChildren = fetchLinkedUsers; // Alias

  const deleteSafeZone = async (zoneId: string) => {
    const { response } = await apiDelete(`/locations/safezone/${zoneId}/`);
    if (!response.ok) {
      throw new Error('Failed to delete safe zone');
    }
    await fetchSafeZonesInternal();
  };

  const updateSafeZone = async (zoneId: string, payload: Record<string, unknown>) => {
    const { access } = await getStoredTokens();
    const response = await fetch(`${API_BASE_URL}/locations/safezone/${zoneId}/`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
        ...(access ? { Authorization: `Bearer ${access}` } : {}),
      },
      body: JSON.stringify(payload),
    });
    if (!response.ok) {
      throw new Error('Failed to update safe zone');
    }
    await fetchSafeZonesInternal();
  };

  const linkUser = async (userIdentifier: string) => {
    const { response, data } = await apiPost('/users/link/', {
      email: userIdentifier,
    });
    if (!response.ok) {
      const message =
        (data && typeof data === 'object'
          ? ((data as { message?: string; detail?: string }).message ||
            (data as { detail?: string }).detail)
          : null) || 'Failed to link user';
      throw new Error(String(message));
    }
  };
  const linkChild = linkUser; // Alias

  const fetchUserLocation = async (userId: string) => {
    const { response, data } = await apiGet(`/locations/location/child/${userId}/`);
    if (!response.ok) {
      throw new Error('Failed to fetch user location');
    }
    const coordinate = normalizeChildLocation(data);
    setUserLocation(coordinate);
    setLinkedUsers((prev) =>
      prev.map((user) =>
        String(user.id) === String(userId)
          ? { ...user, coordinate: coordinate ?? user.coordinate }
          : user,
      ),
    );
  };
  const fetchChildLocation = fetchUserLocation; // Alias

  const updateUserLocation = async () => {
    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const { response, data } = await apiPost('/locations/location/update/', {
      lng: current.coords.longitude,
      lat: current.coords.latitude,
    });
    if (!response.ok) {
      const message =
        (data && typeof data === 'object'
          ? ((data as { message?: string; detail?: string }).message ||
            (data as { detail?: string }).detail)
          : null) || 'Failed to update user location';
      throw new Error(String(message));
    }
  };
  const updateChildLocation = updateUserLocation; // Alias

  const fetchEmergencyHistory = async () => {
    await fetchEmergencyHistoryInternal();
  };

  const sendEmergency = async (trigger: EmergencyTrigger) => {
    await triggerEmergencyAlert({
      trigger,
      contactPhone: emergencyPhone,
      safeZoneName: safeZone?.name,
    });
  };

  const resetSafety = useCallback(async () => {
    // Stop background location tracking
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(LOCATION_TASK_NAME);
      if (started) {
        await Location.stopLocationUpdatesAsync(LOCATION_TASK_NAME);
      }
    } catch (_err) {
      // Ignore errors stopping location
    }
    // Reset all state
    setSafeZone(null);
    setSafeZones([]);
    setLinkedUsers([]);
    setUserLocation(null);
    setEmergencyHistory([]);
    setEmergencyPhoneState('');
    zoneSnapshot = null;
    emergencyPhoneSnapshot = '';
  }, []);

  const value = useMemo(
    () => ({
      safeZone,
      safeZones,
      linkedUsers,
      linkedChildren: linkedUsers,
      userLocation,
      childLocation: userLocation,
      emergencyHistory,
      emergencyPhone,
      setEmergencyPhone,
      setSafeZoneFromCurrentLocation,
      fetchSafeZones,
      fetchLinkedUsers,
      fetchLinkedChildren,
      deleteSafeZone,
      updateSafeZone,
      linkUser,
      linkChild,
      fetchUserLocation,
      fetchChildLocation,
      updateUserLocation,
      updateChildLocation,
      fetchEmergencyHistory,
      requestLocationPermissions,
      sendEmergency,
      resetSafety,
    }),
    [safeZone, safeZones, linkedUsers, userLocation, emergencyHistory, emergencyPhone, resetSafety]
  );

  return <SafetyContext.Provider value={value}>{children}</SafetyContext.Provider>;
}

export function useSafety() {
  const context = useContext(SafetyContext);
  if (!context) {
    throw new Error('useSafety must be used inside SafetyProvider');
  }
  return context;
}
