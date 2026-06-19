import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import { SafetyProvider } from './src/context/SafetyContext';
import { RealTimeAlertsProvider } from './src/context/RealTimeAlertsContext';
import { AuthProvider } from './src/context/AuthContext';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <SafetyProvider>
          <RealTimeAlertsProvider>
            <AppNavigator />
          </RealTimeAlertsProvider>
        </SafetyProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

