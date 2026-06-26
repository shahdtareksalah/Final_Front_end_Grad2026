import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet } from '../api/client';
import { colors } from '../theme/colors';
import { AppHeader } from '../components/AppHeader';
import { DashboardCard } from '../components/DashboardCard';

type Contact = {
  id: string;
  full_name: string;
  email: string;
  avatar?: string;
  role: string;
  direction: 'parent' | 'dependent';
};

const ROLE_LABELS: Record<string, string> = {
  visually_impaired: 'Visually Impaired',
  parent: 'Parent Representative',
  child: 'Dependent Child',
};

export function ContactsScreen({ navigation }: any) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchContacts = useCallback(async () => {
    setLoading(true);
    try {
      const { response, data } = await apiGet('/users/contacts/');
      if (response.ok && data && typeof data === 'object') {
        const body = data as { contacts?: Contact[] };
        if (Array.isArray(body.contacts)) {
          setContacts(body.contacts);
        }
      }
    } catch {
      // Silently catch api failures
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchContacts();
  }, [fetchContacts]);

  const handleCall = (contact: Contact) => {
    navigation.navigate('AudioCall', {
      receiverId: contact.id,
      callerName: contact.full_name,
      isIncoming: false,
    });
  };

  const renderItem = ({ item }: { item: Contact }) => (
    <DashboardCard style={styles.card}>
      <View style={styles.row}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {(item.full_name || '?').charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{item.full_name}</Text>
          <Text style={styles.detail}>
            {ROLE_LABELS[item.role] || item.role}
          </Text>
          <View style={styles.linkBadge}>
            <Ionicons 
              name={item.direction === 'parent' ? 'arrow-up-circle-outline' : 'arrow-down-circle-outline'} 
              size={12} 
              color={colors.primary} 
            />
            <Text style={styles.linkText}>
              {item.direction === 'parent' ? 'Linked Parent Link' : 'Linked Dependent Link'}
            </Text>
          </View>
        </View>
        <TouchableOpacity 
          style={styles.callBtn} 
          onPress={() => handleCall(item)}
          accessibilityLabel={`Call ${item.full_name}`}
        >
          <Ionicons name="call" size={18} color={colors.white} />
        </TouchableOpacity>
      </View>
    </DashboardCard>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader 
        title="Contacts" 
        onBack={() => navigation.goBack()} 
        rightElement={
          <TouchableOpacity 
            style={styles.refreshBtn} 
            onPress={() => void fetchContacts()}
            accessibilityLabel="Refresh Contacts"
          >
            <Ionicons name="refresh-outline" size={22} color={colors.white} />
          </TouchableOpacity>
        }
      />

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="people-outline" size={48} color={colors.textLight} />
              <Text style={styles.emptyText}>No contacts yet</Text>
              <Text style={styles.emptySub}>Connect and link user accounts from Settings to start making quick calls.</Text>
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
  loader: { flex: 1, justifyContent: 'center' },
  list: { 
    paddingTop: 12, 
    paddingBottom: 32 
  },
  card: {
    marginHorizontal: 20,
    marginVertical: 6,
    padding: 14,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primary, // Brand Navy #1A3D63
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  avatarText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
  },
  info: { flex: 1 },
  name: { 
    color: colors.textPrimary, 
    fontSize: 16, 
    fontWeight: '700' 
  },
  detail: { 
    color: colors.textSecondary, 
    fontSize: 12, 
    marginTop: 2,
    fontWeight: '600',
  },
  linkBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(26, 61, 99, 0.08)',
    alignSelf: 'flex-start',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginTop: 6,
    gap: 4,
  },
  linkText: {
    color: colors.textSecondary,
    fontSize: 10,
    fontWeight: '700',
  },
  callBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.info, // Accent Color #4A7FA7
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 100,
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
    paddingHorizontal: 40,
  },
});
