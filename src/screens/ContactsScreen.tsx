import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet } from '../api/client';
import { colors } from '../theme/colors';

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
  parent: 'Parent',
  child: 'Child',
};

const DIRECTION_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  parent: 'chevron-up',
  dependent: 'chevron-down',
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
      // Silently fail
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
    <View style={styles.card}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>
          {(item.full_name || '?').charAt(0).toUpperCase()}
        </Text>
      </View>
      <View style={styles.info}>
        <Text style={styles.name} numberOfLines={1}>{item.full_name}</Text>
        <Text style={styles.detail}>
          {ROLE_LABELS[item.role] || item.role}
          {' · '}
          {item.direction === 'parent' ? 'Linked to you' : 'You are linked'}
        </Text>
      </View>
      <TouchableOpacity style={styles.callBtn} onPress={() => handleCall(item)}>
        <Ionicons name="call-outline" size={20} color={colors.white} />
      </TouchableOpacity>
    </View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.headerBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="chevron-back" size={22} color={colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Contacts</Text>
        <TouchableOpacity style={styles.headerBtn} onPress={() => void fetchContacts()}>
          <Ionicons name="refresh-outline" size={20} color={colors.white} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
      ) : (
        <FlatList
          data={contacts}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          ListEmptyComponent={<Text style={styles.empty}>No contacts yet. Link a user from Settings.</Text>}
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.backgroundDark },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerBtn: {
    width: 40, height: 40, borderRadius: 10,
    backgroundColor: '#1E2A3A',
    alignItems: 'center', justifyContent: 'center',
  },
  headerTitle: { fontSize: 18, fontWeight: '700', color: colors.white },
  list: { padding: 16 },
  loader: { flex: 1, justifyContent: 'center' },
  empty: { color: colors.textLight, textAlign: 'center', marginTop: 20 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#1E2A3A',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    alignItems: 'center',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: colors.white,
    fontSize: 18,
    fontWeight: '700',
  },
  info: { flex: 1 },
  name: { color: colors.white, fontSize: 15, fontWeight: '700' },
  detail: { color: colors.textLight, fontSize: 12, marginTop: 2 },
  callBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.safeZone,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
