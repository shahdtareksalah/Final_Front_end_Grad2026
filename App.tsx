import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import { SafetyProvider } from './src/context/SafetyContext';
import { RealTimeAlertsProvider } from './src/context/RealTimeAlertsContext';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafetyProvider>
        <RealTimeAlertsProvider>
          <AppNavigator />
        </RealTimeAlertsProvider>
      </SafetyProvider>
    </SafeAreaProvider>
  );
}
