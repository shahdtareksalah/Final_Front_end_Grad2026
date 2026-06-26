import React, { useCallback, useEffect, useMemo, useState, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DashboardCard } from '../components/DashboardCard';
import { colors } from '../theme/colors';
import { fetchDashboardStats, type DashboardStatsResponse } from '../api/client';
import { AppHeader } from '../components/AppHeader';
import { AuthContext } from '../context/AuthContext';

function formatStat(n: number) {
  return Number.isFinite(n) ? n.toLocaleString() : '0';
}

function BarChart({
  values,
  labels,
  maxBar,
}: {
  values: number[];
  labels: string[];
  maxBar: number;
}) {
  const safeMax = maxBar > 0 ? maxBar : 1;
  const displayValues = values.length > 0 ? values : [0];
  const displayLabels = labels.length > 0 ? labels : ['—'];

  return (
    <View style={chartStyles.container}>
      <View style={chartStyles.barsRow}>
        {displayValues.map((v, i) => (
          <View key={i} style={chartStyles.barWrapper}>
            <View
              style={[
                chartStyles.bar,
                { height: `${(v / safeMax) * 100}%` },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={chartStyles.labelsRow}>
        {displayLabels.map((label, i) => (
          <Text key={i} style={chartStyles.label}>
            {label}
          </Text>
        ))}
      </View>
    </View>
  );
}

const chartStyles = StyleSheet.create({
  container: {
    height: 140,
    marginTop: 12,
  },
  barsRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255,255,255,0.4)',
    borderRadius: 12,
    paddingVertical: 10,
  },
  barWrapper: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginHorizontal: 4,
  },
  bar: {
    width: '60%',
    minHeight: 4,
    backgroundColor: colors.primary, // Brand Navy #1A3D63 for visualization contrast
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
  },
  labelsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    marginTop: 8,
  },
  label: {
    flex: 1,
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    textAlign: 'center',
  },
});

export function AdminDashboardScreen({ navigation }: any) {
  const auth = useContext(AuthContext);

  if (auth?.user?.role !== 'admin') {
    return null;
  }

  const [stats, setStats] = useState<DashboardStatsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDashboardStats();
      setStats(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load dashboard.');
      setStats(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const metrics = useMemo(() => {
    if (!stats) return [];
    return [
      {
        key: 'users',
        label: 'Total Users',
        value: formatStat(stats.total_users),
        icon: 'people-outline',
      },
      {
        key: 'children',
        label: 'Children Monitored',
        value: formatStat(stats.children_monitored),
        icon: 'locate-outline',
      },
      {
        key: 'emergency',
        label: 'Emergency Cases',
        value: formatStat(stats.emergency_cases),
        icon: 'alert-circle-outline',
      },
      {
        key: 'ai',
        label: 'AI Events',
        value: formatStat(stats.ai_events),
        icon: 'hardware-chip-outline',
      },
    ];
  }, [stats]);

  const chartValues = stats?.chart_data?.map((p) => p.count) ?? [];
  const chartLabels = stats?.chart_data?.map((p) => p.time) ?? [];
  const maxBar = chartValues.length > 0 ? Math.max(...chartValues, 1) : 1;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <AppHeader 
        title="Admin Console" 
        onBack={() => navigation.goBack()}
        rightElement={
          <View style={styles.headerRight}>
            <TouchableOpacity 
              style={styles.headerRightBtn}
              accessibilityLabel="Refresh Statistics"
              onPress={() => void load()}
            >
              <Ionicons name="refresh-outline" size={20} color={colors.white} />
            </TouchableOpacity>
          </View>
        }
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {error ? (
          <View style={styles.errorBanner}>
            <Ionicons name="warning" size={16} color={colors.emergency} />
            <Text style={styles.errorText} accessibilityRole="alert">
              {error}
            </Text>
          </View>
        ) : null}

        {loading && !stats ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Fetching system metrics...</Text>
          </View>
        ) : null}

        {stats ? (
          <>
            <View style={styles.metricsGrid}>
              {metrics.map((m) => (
                <DashboardCard key={m.key} style={styles.metricCard}>
                  <View style={styles.metricHeader}>
                    <View style={styles.iconBg}>
                      <Ionicons
                        name={m.icon as any}
                        size={20}
                        color={m.key === 'emergency' ? colors.emergency : colors.primary}
                      />
                    </View>
                    <Ionicons name="trending-up" size={16} color={colors.textLight} />
                  </View>
                  <Text style={styles.metricLabel}>{m.label}</Text>
                  <Text style={styles.metricValue}>{m.value}</Text>
                </DashboardCard>
              ))}
            </View>

            <DashboardCard title="AI Incident Detections">
              <BarChart values={chartValues} labels={chartLabels} maxBar={maxBar} />
            </DashboardCard>

            <DashboardCard title="System Activity Logs">
              {(stats.recent_logs ?? []).map((log, i) => {
                const badgeLabel = log.alert_type.split(/\s+/)[0] || 'Log';
                return (
                  <View key={`${log.timestamp}-${i}`} style={styles.logRow}>
                    <View style={styles.logBadge}>
                      <Text style={styles.logBadgeText} numberOfLines={1}>
                        {badgeLabel}
                      </Text>
                    </View>
                    <Text style={styles.logMessage} numberOfLines={1}>
                      {log.alert_type}
                    </Text>
                    <Text style={styles.logTime}>{log.timestamp}</Text>
                  </View>
                );
              })}
            </DashboardCard>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerRightBtn: {
    padding: 8,
  },
  scroll: { flex: 1 },
  scrollContent: { paddingBottom: 32 },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    marginTop: 16,
    marginBottom: 8,
  },
  metricCard: {
    flex: 1,
    minWidth: '44%',
    marginHorizontal: 8,
    marginVertical: 6,
    padding: 14,
  },
  metricHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  iconBg: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.textPrimary,
    marginTop: 4,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(26, 61, 99, 0.12)',
    gap: 8,
  },
  logBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: colors.primary, // Brand Navy for badge highlight
  },
  logBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: colors.white,
  },
  logMessage: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  logTime: {
    fontSize: 11,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF0F0',
    borderRadius: 12,
    padding: 12,
    marginHorizontal: 20,
    marginTop: 16,
    gap: 8,
    borderWidth: 1,
    borderColor: '#FFCDD2',
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.emergency,
  },
  loadingContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textSecondary,
  },
});
