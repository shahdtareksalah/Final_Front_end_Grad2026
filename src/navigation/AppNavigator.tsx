import React, { useEffect, useState, useContext } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { getStoredTokens, refreshAccessToken, apiGet } from '../api/client';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '../context/AuthContext';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { CreateAccountScreen } from '../screens/CreateAccountScreen';
import { SignupScreen } from '../screens/SignupScreen';
import { ContactsScreen } from '../screens/ContactsScreen';
import { HomeScreen } from '../screens/HomeScreen';
import { ChildLocationScreen } from '../screens/ChildLocationScreen';
import { EmergencyScreen } from '../screens/EmergencyScreen';
import { VideoAssistanceScreen } from '../screens/VideoAssistanceScreen';
import { VideoScreen } from '../screens/VideoScreen';
import { ParentDashboardScreen } from '../screens/ParentDashboardScreen';
import { ParentDashboardLocationScreen } from '../screens/ParentDashboardLocationScreen';
import { AdminDashboardScreen } from '../screens/AdminDashboardScreen';
import { SettingsScreen } from '../screens/SettingsScreen';
import { OCRScreen } from '../screens/OCRScreen';
import { VoiceTestScreen } from '../screens/VoiceTestScreen';
import { LinkUserScreen } from '../screens/LinkUserScreen';
import { CreateSafeZoneScreen } from '../screens/CreateSafeZoneScreen';
import { AlertHistoryScreen } from '../screens/AlertHistoryScreen';
import { RealTimeAIScreen } from '../screens/RealTimeAIScreen';
import { AudioCallScreen } from '../screens/AudioCallScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { VerifyEmailScreen } from '../screens/VerifyEmailScreen';
import { MagicLoginScreen } from '../screens/MagicLoginScreen';
import { colors } from '../theme/colors';
import { navigationRef } from './navigationRef';
import { GlobalVoiceOverlay } from '../components/GlobalVoiceOverlay';
import type { AudioCallRouteParams } from '../types/call';

export type RootStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  Signup: undefined;
  CreateAccount: { voiceStart?: boolean } | undefined;
  Contacts: undefined;
  Home: undefined;
  VoiceTest: undefined;
  ChildLocation: undefined;
  Emergency: undefined;
  Camera: undefined;
  CameraAssistance: undefined;
  OCR: { autoRead?: boolean } | undefined;
  ParentDashboard: undefined;
  LinkChild: undefined;
  Dashboard: undefined;
  LinkUser: undefined;
  ParentDashboardLocation: { dependentId: string; dependentName: string };
  AdminDashboard: undefined;
  Settings: undefined;
  AlertHistory: undefined;
  RealTimeAI: undefined;
  Notifications: undefined;
  CreateSafeZone: {
    dependentId: string;
    dependentName?: string;
    editMode?: boolean;
    zoneId?: string;
    zoneName?: string;
    radius?: number;
    selectedPoint?: { latitude: number; longitude: number };
  };
  AudioCall: AudioCallRouteParams | undefined;
  VerifyEmail: { token: string } | undefined;
  MagicLogin: { token: string } | undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  const auth = useContext(AuthContext);
  const [isReady, setIsReady] = useState(false);
  const [initialRoute, setInitialRoute] = useState<'Onboarding' | 'Home' | 'Login' | 'CameraAssistance'>('Onboarding');

  useEffect(() => {
    async function checkSession() {
      try {
        const tokens = await getStoredTokens();
        let userRole = '';

        // Try loading stored user profile to set user context and get the role
        try {
          const profileStr = await AsyncStorage.getItem('user_profile');
          if (profileStr) {
            const profile = JSON.parse(profileStr);
            if (profile) {
              auth.setUser(profile);
              userRole = profile.role;
            }
          }
        } catch (profileErr) {
          console.warn('Failed to parse user profile on startup', profileErr);
        }

        if (tokens.access) {
          if (userRole === 'visually_impaired') {
            setInitialRoute('CameraAssistance');
          } else {
            setInitialRoute('Home');
          }
        } else if (tokens.refresh) {
          const newAccess = await refreshAccessToken();
          if (newAccess) {
            try {
              const { response: meRes, data: meData } = await apiGet('/users/me/');
              if (meRes.ok && meData) {
                auth.setUser(meData as any);
                userRole = (meData as any).role || userRole;
              }
            } catch (meErr) {
              console.warn('Failed to fetch user profile on token refresh', meErr);
            }

            if (userRole === 'visually_impaired') {
              setInitialRoute('CameraAssistance');
            } else {
              setInitialRoute('Home');
            }
          } else {
            setInitialRoute('Login');
          }
        } else {
          setInitialRoute('Onboarding');
        }
      } catch (err) {
        setInitialRoute('Onboarding');
      }
      setIsReady(true);
    }
    checkSession();
  }, []);

  if (!isReady) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.backgroundDark }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  const linking = {
    prefixes: ['smartaid://'],
    config: {
      screens: {
        VerifyEmail: 'verify/:token',
        MagicLogin: 'magic-login/:token',
        Login: 'login',
      },
    },
  };

  return (
    <GlobalVoiceOverlay>
      <NavigationContainer ref={navigationRef} linking={linking}>
        <Stack.Navigator
          initialRouteName={initialRoute}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'slide_from_right',
          }}
        >
          <Stack.Screen name="Onboarding" component={OnboardingScreen} />
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="Signup" component={SignupScreen} />
          <Stack.Screen name="CreateAccount" component={CreateAccountScreen} />
          <Stack.Screen name="Contacts" component={ContactsScreen} />
          <Stack.Screen
            name="Home"
            component={HomeScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="ChildLocation"
            component={ChildLocationScreen}
            options={{ contentStyle: { backgroundColor: colors.primaryDark } }}
          />
          <Stack.Screen name="Emergency" component={EmergencyScreen} />
          <Stack.Screen
            name="Camera"
            component={VideoScreen}
            options={{ contentStyle: { backgroundColor: colors.primaryDark } }}
          />
          <Stack.Screen
            name="CameraAssistance"
            component={VideoAssistanceScreen}
            options={{ contentStyle: { backgroundColor: colors.primaryDark } }}
          />
          <Stack.Screen
            name="OCR"
            component={OCRScreen}
            options={{ contentStyle: { backgroundColor: colors.primaryDark } }}
          />
          <Stack.Screen
            name="ParentDashboard"
            component={ParentDashboardScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="Dashboard"
            component={ParentDashboardScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="LinkChild"
            component={LinkUserScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="LinkUser"
            component={LinkUserScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="CreateSafeZone"
            component={CreateSafeZoneScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="ParentDashboardLocation"
            component={ParentDashboardLocationScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="AdminDashboard"
            component={AdminDashboardScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="Settings"
            component={SettingsScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="AlertHistory"
            component={AlertHistoryScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="RealTimeAI"
            component={RealTimeAIScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="AudioCall"
            component={AudioCallScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="Notifications"
            component={NotificationsScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="VoiceTest"
            component={VoiceTestScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="VerifyEmail"
            component={VerifyEmailScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
          <Stack.Screen
            name="MagicLogin"
            component={MagicLoginScreen}
            options={{ contentStyle: { backgroundColor: colors.backgroundDark } }}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </GlobalVoiceOverlay>
  );
}