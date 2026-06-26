import React from 'react';
import { View, Text, StyleSheet, ViewStyle } from 'react-native';
import { colors } from '../theme/colors';

interface StatusBadgeProps {
  type: 'success' | 'warning' | 'danger' | 'info';
  label: string;
  style?: ViewStyle;
}

export function StatusBadge({ type, label, style }: StatusBadgeProps) {
  const stylesMap = {
    success: styles.success,
    warning: styles.warning,
    danger: styles.danger,
    info: styles.info,
  };

  const textStylesMap = {
    success: styles.textSuccess,
    warning: styles.textWarning,
    danger: styles.textDanger,
    info: styles.textInfo,
  };

  return (
    <View style={[styles.badge, stylesMap[type], style]}>
      <View style={[styles.dot, type === 'success' ? styles.dotSuccess : type === 'warning' ? styles.dotWarning : type === 'danger' ? styles.dotDanger : styles.dotInfo]} />
      <Text style={[styles.text, textStylesMap[type]]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    gap: 6,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotSuccess: { backgroundColor: colors.success },
  dotWarning: { backgroundColor: colors.warning },
  dotDanger: { backgroundColor: colors.error },
  dotInfo: { backgroundColor: colors.info },
  text: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  success: { backgroundColor: '#E2F3E7' },
  textSuccess: { color: colors.success },
  warning: { backgroundColor: '#FFF3E0' },
  textWarning: { color: colors.warning },
  danger: { backgroundColor: '#FFEBEE' },
  textDanger: { color: colors.error },
  info: { backgroundColor: '#E1F0FA' },
  textInfo: { color: colors.info },
});
