import React from 'react';
import { StyleSheet, View } from 'react-native';

export function GlobalVoiceOverlay({ children }: { children: React.ReactNode }) {
  return <View style={styles.overlay}>{children}</View>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1 },
});
