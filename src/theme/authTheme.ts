// Design tokens for the Login / Sign Up screens.
// Matches the pastel-lavender "trusty." reference layout.
// Kept separate from the app's main theme so these two screens
// stay pixel-consistent with each other regardless of other changes.

export const authTheme = {
  colors: {
    pageBackground: '#F6FAFD',
    card: '#B3CFE5', // Soft Blue dominant card
    textPrimary: '#0A1931', // High Emphasis Navy
    textSecondary: '#1A3D63', // Brand Navy
    label: '#0A1931',
    placeholder: '#4A7FA7',
    inputBackground: '#FFFFFF',
    inputBorder: '#1A3D63',
    divider: '#1A3D63',
    dividerText: '#1A3D63',
    gradientStart: '#1A3D63',
    gradientEnd: '#4A7FA7',
    socialBorder: '#1A3D63',
    facebook: '#1877F2',
    google: '#DB4437',
    error: '#EF4444',
  },
  radius: {
    card: 24,
    input: 12,
    button: 12,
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
