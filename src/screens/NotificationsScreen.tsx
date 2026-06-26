import React, { useEffect } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '../theme/colors';
import { useNotifications } from '../context/NotificationsContext';
import { AppHeader } from '../components/AppHeader';

export function NotificationsScreen({ navigation }: any) {
  const { notifications, refreshNotifications, markAllSeen, markSeen, loading } = useNotifications();

  useEffect(() => {
    void refreshNotifications();
    const timer = setTimeout(() => void markAllSeen(), 1000);
    return () => clearTimeout(timer);
  }, []);

  const handlePress = async (item: typeof notifications[0]) => {
    await markSeen([item.id]);

    if (item.type === 'missed_call' || item.type === 'call_declined') {
      if (item.other_user_id) {
        navigation.navigate('AudioCall', {
          receiverId: item.other_user_id,
          callerName: item.other_user_name,
          isIncoming: false,
        });
      }
    } else if (item.type === 'alert') {
      try {
        const raw = await AsyncStorage.getItem('user_profile');
        if (raw) {
          const profile = JSON.parse(raw);
          const role = profile?.user?.role ?? '';
          if (role === 'parent' && item.other_user_id) {
            navigation.navigate('ParentDashboardLocation', {
              dependentId: item.other_user_id,
              dependentName: item.other_user_name,
            });
            return;
          }
        }
      } catch (_err) {
        // ignore
      }
      navigation.navigate('Home');
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'missed_call': return 'call-outline';
      case 'call_declined': return 'call-outline';
      case 'alert': return 'warning-outline';
      default: return 'notifications-outline';
    }
  };

  const getIconBg = (type: string) => {
    switch (type) {
      case 'missed_call': return '#FFEFC2';
      case 'call_declined': return '#FFF0F0';
      case 'alert': return '#FFF0F0';
      default: return '#FFFFFF';
    }
  };

  const getIconColor = (type: string) => {
    switch (type) {
      case 'missed_call': return colors.textLight; // Accent Blue
      case 'call_declined': return colors.emergency;
      case 'alert': return colors.emergency;
      default: return colors.primary;
    }
  };

  const renderItem = ({ item }: { item: typeof notifications[0] }) => (
    <TouchableOpacity
      style={[
        styles.card, 
        item.seen ? styles.cardSeen : styles.cardUnseen
      ]}
      onPress={() => void handlePress(item)}
      activeOpacity={0.8}
    >
      {!item.seen && <View style={styles.unseenDot} />}
      <View style={[styles.iconBg, { backgroundColor: getIconBg(item.type) }]}>
        <Ionicons name={getIcon(item.type) as any} size={22} color={getIconColor(item.type)} />
      </View>
      <View style={styles.content}>
        <Text style={[styles.name, item.seen && styles.nameSeen]} numberOfLines={1}>
          {item.other_user_name}
        </Text>
        <Text style={[styles.message, item.seen && styles.messageSeen]} numberOfLines={2}>
          {item.message}
        </Text>
        <Text style={styles.time}>
          {item.timestamp ? new Date(item.timestamp).toLocaleDateString() + ' at ' + new Date(item.timestamp).toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'}) : ''}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.primary} />
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader 
        title="Notifications" 
        onBack={() => navigation.goBack()} 
        rightElement={
          <TouchableOpacity 
            style={styles.refreshBtn} 
            onPress={() => void refreshNotifications()}
            accessibilityLabel="Refresh Notifications"
          >
            <Ionicons name="refresh-outline" size={22} color={colors.white} />
          </TouchableOpacity>
        }
      />

      {loading && notifications.length === 0 ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="notifications-off-outline" size={48} color={colors.textLight} />
              <Text style={styles.emptyText}>No notifications yet</Text>
              <Text style={styles.emptySub}>All incoming call updates and perimeter alerts will appear here.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  refreshBtn: {
    padding: 8,
  },
  list: { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 },
  loader: { flex: 1, justifyContent: 'center' },
  card: {
    flexDirection: 'row',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    alignItems: 'center',
    borderWidth: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  cardUnseen: {
    backgroundColor: colors.cardLight, // Dominant Surface #B3CFE5
    borderColor: colors.border,
  },
  cardSeen: {
    backgroundColor: 'rgba(179, 207, 229, 0.35)', // Faded soft blue
    borderColor: 'rgba(26, 61, 99, 0.25)',
    opacity: 0.8,
  },
  unseenDot: {
    width: 8, 
    height: 8, 
    borderRadius: 4,
    backgroundColor: colors.textLight, // Accent Blue #4A7FA7
    position: 'absolute', 
    left: 6, 
    top: 14,
  },
  iconBg: {
    width: 44, 
    height: 44, 
    borderRadius: 22,
    alignItems: 'center', 
    justifyContent: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(26, 61, 99, 0.1)',
  },
  content: { flex: 1 },
  name: { color: colors.textPrimary, fontSize: 15, fontWeight: '700' },
  nameSeen: { color: colors.textSecondary },
  message: { color: colors.textPrimary, fontSize: 13, marginTop: 2, lineHeight: 17 },
  messageSeen: { color: colors.textSecondary },
  time: { color: colors.textSecondary, fontSize: 11, marginTop: 4, fontWeight: '500' },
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
