import React, { useEffect, useState } from 'react';
import { View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { apiGet, apiPost } from '../api/client';
import { colors } from '../theme/colors';
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';
import { StatusBadge } from '../components/StatusBadge';
import { AppButton } from '../components/AppButton';

type AlertData = {
  id: string;
  status: 'active' | 'resolved';
  created_at: string;
  location: { type: string; coordinates: [number, number] } | [number, number]; // GeoJSON point or array
};

export function AlertHistoryScreen({ navigation }: any) {
  const [alerts, setAlerts] = useState<AlertData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAlerts();
  }, []);

  const fetchAlerts = async () => {
    try {
      const { response, data } = await apiGet('/emergency/history/');
      if (response.ok && Array.isArray(data)) {
        // Sort: Active first, then by date descending
        const sortedAlerts = data.sort((a: AlertData, b: AlertData) => {
          if (a.status === 'active' && b.status !== 'active') return -1;
          if (a.status !== 'active' && b.status === 'active') return 1;
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        });
        setAlerts(sortedAlerts);
      } else {
        Alert.alert('Error', 'Failed to fetch alert history.');
      }
    } catch (error) {
      console.error('Failed to fetch alerts', error);
      Alert.alert('Error', 'An error occurred while fetching alerts.');
    } finally {
      setLoading(false);
    }
  };

  const resolveAlert = async (id: string) => {
    try {
      const { response } = await apiPost(`/emergency/${id}/resolve/`, undefined);
      if (response.ok) {
        // Mark resolved and sort immediately
        setAlerts((prevAlerts) =>
          prevAlerts
            .map((alert) => (String(alert.id) === String(id) ? { ...alert, status: 'resolved' as const } : alert))
            .sort((a, b) => {
              if (a.status === 'active' && b.status !== 'active') return -1;
              if (a.status !== 'active' && b.status === 'active') return 1;
              return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
            })
        );
      } else {
        Alert.alert('Error', 'Failed to resolve alert.');
      }
    } catch (error) {
      console.error('Failed to resolve alert', error);
      Alert.alert('Error', 'An error occurred while resolving the alert.');
    }
  };

  const renderItem = ({ item }: { item: AlertData }) => {
    const isActive = item.status === 'active';
    let lng = 0, lat = 0;
    
    // Parse GeoJSON location coords
    if (Array.isArray(item.location)) {
      [lng, lat] = item.location;
    } else if (item.location?.coordinates) {
      [lng, lat] = item.location.coordinates;
    }

    return (
      <View style={[styles.card, isActive ? styles.activeCard : styles.resolvedCard]}>
        <View style={styles.cardHeader}>
          <View style={styles.badgeRow}>
            <Ionicons 
              name={isActive ? "alert-circle" : "checkmark-circle"} 
              size={18} 
              color={isActive ? colors.emergency : colors.success} 
            />
            <Text style={[styles.title, isActive ? styles.activeText : styles.resolvedText]}>
              {isActive ? 'EMERGENCY PANIC' : 'EMERGENCY LOG'}
            </Text>
          </View>
          <Text style={styles.date}>
            {new Date(item.created_at).toLocaleDateString()} at {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </Text>
        </View>

        <View style={styles.locationContainer}>
          <View style={styles.locationPinBg}>
            <Ionicons name="location" size={18} color={isActive ? colors.emergency : colors.primary} />
          </View>
          <View style={styles.locationDetails}>
            <Text style={styles.locationLabel}>Coordinates</Text>
            <Text style={styles.coordsText}>
              Latitude: {lat.toFixed(5)} · Longitude: {lng.toFixed(5)}
            </Text>
          </View>
        </View>

        <View style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <StatusBadge 
            type={isActive ? "danger" : "success"} 
            label={isActive ? "ALERT ACTIVE" : (item.status === 'resolved' ? "RESOLVED" : "SAFE")} 
          />
          {isActive && (
            <AppButton 
              title="Mark as Safe"
              variant="danger"
              onPress={() => void resolveAlert(item.id)}
              icon="checkmark-done-outline"
              style={styles.resolveBtn}
            />
          )}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader title="Alert History" onBack={() => navigation.goBack()} />

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="shield-outline" size={48} color={colors.textLight} />
              <Text style={styles.emptyText}>No emergency logs found.</Text>
              <Text style={styles.emptySub}>All panic signals and broadcast histories will appear here.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  loader: { flex: 1, justifyContent: 'center' },
  listContent: { 
    paddingHorizontal: 20, 
    paddingTop: 16, 
    paddingBottom: 32 
  },
  
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  activeCard: { 
    backgroundColor: '#FFF5F5', 
    borderColor: '#FFCDD2' 
  },
  resolvedCard: { 
    backgroundColor: colors.cardLight, 
    borderColor: colors.border 
  },
  
  cardHeader: { 
    flexDirection: 'row', 
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
    flexWrap: 'wrap',
    gap: 8,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: { 
    fontSize: 14, 
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  activeText: { 
    color: colors.emergency 
  },
  resolvedText: { 
    color: colors.textPrimary 
  },
  date: { 
    color: colors.textSecondary, 
    fontSize: 11,
    fontWeight: '600',
  },
  
  locationContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    borderRadius: 10,
    padding: 10,
    gap: 10,
  },
  locationPinBg: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationDetails: {
    flex: 1,
  },
  locationLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  coordsText: { 
    fontSize: 13, 
    fontWeight: '700',
    color: colors.textPrimary,
    marginTop: 1,
  },
  
  resolveBtn: {
    marginTop: 12,
    borderRadius: 10,
  },
  
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 80,
    gap: 12,
  },
  emptyText: { 
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  emptySub: {
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingHorizontal: 32,
  },
});
