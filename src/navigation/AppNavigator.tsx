import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { CreateAccountScreen } from '../screens/CreateAccountScreen';
import { SignupScreen } from '../screens/SignupScreen';
import { EmergencyContactScreen } from '../screens/EmergencyContactScreen';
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
import { LinkChildScreen } from '../screens/LinkChildScreen';
import { CreateSafeZoneScreen } from '../screens/CreateSafeZoneScreen';
import { AlertHistoryScreen } from '../screens/AlertHistoryScreen';
import { RealTimeAIScreen } from '../screens/RealTimeAIScreen';
import { colors } from '../theme/colors';

export type RootStackParamList = {
  Onboarding: undefined;
  Login: undefined;
  Signup: undefined;
  CreateAccount: undefined;
  EmergencyContact: undefined;
  Home: undefined;
  ChildLocation: undefined;
  Emergency: undefined;
  Camera: undefined;
  CameraAssistance: undefined;
  OCR: { autoRead?: boolean } | undefined;
  ParentDashboard: undefined;
  ParentDashboardLocation: { dependentId: string; dependentName: string };
  AdminDashboard: undefined;
  Settings: undefined;
  LinkChild: undefined;
  AlertHistory: undefined;
  RealTimeAI: undefined;
  CreateSafeZone: { dependentId: string; dependentName?: string };
};

const Stack = createNativeStackNavigator<RootStackParamList>();

export function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName="Onboarding"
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
        <Stack.Screen name="EmergencyContact" component={EmergencyContactScreen} />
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
          name="LinkChild"
          component={LinkChildScreen}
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
      </Stack.Navigator>
    </NavigationContainer>
  );
}
