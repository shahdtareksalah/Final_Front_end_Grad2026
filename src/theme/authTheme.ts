// Design tokens for the Login / Sign Up screens.
// Matches the pastel-lavender "trusty." reference layout.
// Kept separate from the app's main theme so these two screens
// stay pixel-consistent with each other regardless of other changes.

export const authTheme = {
  colors: {
    pageBackground: '#EAE0CF',
    card: '#FFFFFF',
    textPrimary: '#111844',
    textSecondary: '#4B5694',
    label: '#4B5694',
    placeholder: '#7288AE',
    inputBackground: '#FFFFFF',
    inputBorder: '#7288AE',
    divider: '#7288AE',
    dividerText: '#4B5694',
    gradientStart: '#111844',
    gradientEnd: '#4B5694',
    socialBorder: '#7288AE',
    facebook: '#1877F2',
    google: '#DB4437',
    error: '#EF4444',
  },
  radius: {
    card: 32,
    input: 16,
    button: 16,
    pill: 999,
  },
  spacing: {
    xs: 6,
    sm: 12,
    md: 20,
    lg: 28,
    xl: 36,
  },
};
