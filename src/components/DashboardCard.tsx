import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ViewStyle } from 'react-native';
import { colors } from '../theme/colors';

interface DashboardCardProps {
  children: React.ReactNode;
  title?: string;
  onPress?: () => void;
  style?: ViewStyle;
  accent?: boolean;
}

export function DashboardCard({ children, title, onPress, style, accent }: DashboardCardProps) {
  const Container = onPress ? TouchableOpacity : View;
  
  return (
    <Container
      style={[
        styles.card,
        accent && styles.accentCard,
        style
      ]}
      onPress={onPress}
      activeOpacity={onPress ? 0.9 : 1}
    >
      {title ? <Text style={[styles.title, accent && styles.accentTitle]}>{title}</Text> : null}
      {children}
    </Container>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.cardLight,
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 20,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.02,
    shadowRadius: 4,
    elevation: 1,
  },
  accentCard: {
    backgroundColor: colors.cardDark,
    borderColor: 'transparent',
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  accentTitle: {
    color: colors.white,
  },
});
