import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppNavigator } from './src/navigation/AppNavigator';
import { SafetyProvider } from './src/context/SafetyContext';
import { RealTimeAlertsProvider } from './src/context/RealTimeAlertsContext';
import { AuthProvider } from './src/context/AuthContext';
import { NotificationsProvider } from './src/context/NotificationsContext'; 
import { LogBox } from 'react-native';

// 💡 بنخفي التحذيرات القديمة بتاعة المكتبات عشان التيرمينال تبقى نظيفة
LogBox.ignoreLogs(['new NativeEventEmitter()', '[Push] getExpoPushTokenAsync failed']);

// ✅ الطريقة الموديلر الصح والأحدث للـ Firebase من غير استخدام "this"
import { initializeApp, getApps } from '@react-native-firebase/app';

if (getApps().length === 0) {
  initializeApp({
    projectId: "testsmartaid",
    appId: "1:1032362372731:android:a412e6a2f19dca3528fcde",
    apiKey: "AIzaSyCGyyUgvOL7j-5Nln6NN3UQtNmPADQmw6k",
  });
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <AuthProvider>
        <SafetyProvider>
          <NotificationsProvider>
            <RealTimeAlertsProvider>
              <AppNavigator />
            </RealTimeAlertsProvider>
          </NotificationsProvider>
        </SafetyProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}