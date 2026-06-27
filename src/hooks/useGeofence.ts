import { useState, useEffect, useRef, useCallback } from 'react';
import * as Notifications from 'expo-notifications';
import { apiPost } from '../api/client';
import { GeofenceResponse } from '../types/geofence';

interface UseGeofenceOptions {
  childId: string;
  pollingIntervalMs?: number; // default: 10000 (10 seconds)
  enabled?: boolean;
}

export function useGeofence(options: UseGeofenceOptions) {
  const { childId, pollingIntervalMs = 10000, enabled = true } = options;

  const [data, setData] = useState<GeofenceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const lastSafeRef = useRef<boolean | null>(null);

  const checkGeofence = useCallback(async () => {
    if (!childId) {
      setError('Child ID is required for geofence check');
      return;
    }
    try {
      const { response, data: resData } = await apiPost('/locations/geofence/check/', {
        child_id: childId,
      });

      if (!response.ok) {
        throw new Error(
          resData && typeof resData === 'object' && 'detail' in resData
            ? String((resData as any).detail)
            : `Request failed with status ${response.status}`
        );
      }

      const parsedData = resData as GeofenceResponse;
      const isSafeNow = parsedData.safety_status.is_safe;

      if (lastSafeRef.current !== false && isSafeNow === false) {
        try {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: '⚠️ Geofence Breach Alert',
              body: parsedData.safety_status.alert_message || 'Dependent has left the designated safe zone!',
              sound: true,
              priority: Notifications.AndroidNotificationPriority.HIGH,
            },
            trigger: null,
          });
        } catch (notifErr) {
          console.warn('Failed to schedule local notification', notifErr);
        }
      }

      lastSafeRef.current = isSafeNow;
      setData(parsedData);
      setError(null);
    } catch (err: any) {
      console.error('[useGeofence] Error checking geofence:', err);
      setError(err?.message || 'Network error checking geofence status');
    }
  }, [childId]);

  const runCheck = useCallback(async () => {
    setLoading(true);
    await checkGeofence();
    setLoading(false);
  }, [checkGeofence]);

  useEffect(() => {
    if (!enabled || !childId) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    // Run immediately on start
    runCheck();

    // Setup interval
    timerRef.current = setInterval(() => {
      runCheck();
    }, pollingIntervalMs);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [enabled, pollingIntervalMs, runCheck, childId]);

  return {
    data,
    error,
    loading,
    refetch: runCheck,
  };
}
