import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { OnboardingIllustration } from '../components/OnboardingIllustration';
import { authTheme } from '../theme/authTheme';

const { width } = Dimensions.get('window');
const { colors, radius, spacing } = authTheme;

export function OnboardingScreen({ navigation }: any) {
  const handleGetStarted = () => {
    navigation.navigate('Signup');
  };

  const handleSignIn = () => {
    navigation.navigate('Login');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Top/Illustration Section */}
        <View style={styles.illustrationContainer}>
          <OnboardingIllustration width={width * 0.9} height={width * 1.1} />
        </View>

        {/* Text Section */}
  {/* Text Section */}
<View style={styles.textContainer}>
  <Text style={styles.bigText}>
    Hey! I'm Rafeeq,
  </Text>

  <Text style={styles.smallText}>
   ..walking this journey with you
    <Text style={styles.highlightDot}>.</Text>
  </Text>
</View>

        {/* Action Section */}
        <View style={styles.actionsContainer}>
          <TouchableOpacity
            style={styles.ctaButton}
            onPress={handleGetStarted}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={[colors.gradientStart, colors.gradientEnd]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.gradientFill}
            >
              <Text style={styles.ctaButtonText}>Get Started</Text>
            </LinearGradient>
          </TouchableOpacity>

          {/* Footer Link */}
          <TouchableOpacity
            style={styles.footerLink}
            onPress={handleSignIn}
            activeOpacity={0.7}
          >
            <Text style={styles.footerText}>
              Already have an account? <Text style={styles.boldText}>Sign In</Text>
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.pageBackground, // Warm Cream (#F3E4C9)
  },
  container: {
    flex: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingBottom: 24,
  },
  illustrationContainer: {
    flex: 1.1,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  textContainer: {
    width: '100%',
    paddingVertical: 12,
  },
  bigText: {
    fontSize: 34,
    fontWeight: '800',
    color: colors.textPrimary, // Primary Dark Blue (#0A2947)
    textAlign: 'left',
    lineHeight: 40,
    letterSpacing: -1,
    alignSelf: 'flex-start',
  },
  smallText: {
    marginTop: 10,
    fontSize: 16,
    fontWeight: '600',
    color: colors.textSecondary, // Accent Brown (#8B5E3C)
    textAlign: 'left',
    alignSelf: 'flex-start',
    lineHeight: 22,
    width: '100%',
  },
  highlightDot: {
    color: colors.label, // Accent Brown (#8B5E3C)
  },
  actionsContainer: {
    width: '100%',
    alignItems: 'center',
    marginBottom: 12,
  },
  ctaButton: {
    width: '100%',
    borderRadius: radius.button,
    overflow: 'hidden',
    shadowColor: colors.gradientStart,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  gradientFill: {
    height: 56,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  footerLink: {
    marginTop: 20,
    paddingVertical: 8,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: 15,
  },
  boldText: {
    fontWeight: '700',
    color: colors.textPrimary, // Primary Dark Blue (#0A2947)
  },
});
