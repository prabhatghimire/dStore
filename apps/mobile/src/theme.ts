import { Platform, TextStyle, ViewStyle } from 'react-native';

/** Design tokens — must match docs/05-mobile-app-plan.md §3. */
export const colors = {
  // Brand
  navy: '#12284C',
  blue: '#1F5FBF',
  // Feedback
  green: '#1B8A4B',
  amber: '#B7791F',
  red: '#C0392B',
  // Neutrals
  ink: '#1B2430',
  grey: '#6B7280',
  surface: '#EEF2F8',
  bg: '#F6F8FC',
  card: '#FFFFFF',
  border: '#DCE3EE',
  borderStrong: '#C4CEDD',
  white: '#FFFFFF',
  // Tinted surfaces
  navySoft: '#E8EDF6',
  blueSoft: '#E7F0FC',
  greenSoft: '#E4F3EA',
  amberSoft: '#FBF1DF',
  redSoft: '#FBE8E6',
  overlay: 'rgba(15, 23, 42, 0.45)',
} as const;

/** 4-pt spacing grid. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  sm: 8,
  button: 10,
  card: 12,
  input: 10,
  chip: 999,
  pill: 999,
} as const;

/** Minimum touch target (44 pt as required by the plan). */
export const TOUCH = 44;

/** Type scale from the plan: title 22/28, section 16/22, body 14/20, caption 12/16. */
export const type = {
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700', color: colors.ink } as TextStyle,
  section: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: colors.ink } as TextStyle,
  body: { fontSize: 14, lineHeight: 20, fontWeight: '400', color: colors.ink } as TextStyle,
  bodyStrong: { fontSize: 14, lineHeight: 20, fontWeight: '600', color: colors.ink } as TextStyle,
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400', color: colors.grey } as TextStyle,
  captionStrong: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: colors.grey } as TextStyle,
  big: { fontSize: 28, lineHeight: 34, fontWeight: '700', color: colors.ink } as TextStyle,
} as const;

export const shadow: ViewStyle = Platform.select<ViewStyle>({
  ios: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
  android: { elevation: 2 },
  default: { boxShadow: '0 3px 10px rgba(15, 23, 42, 0.06)' } as ViewStyle,
}) as ViewStyle;

export const cardBase: ViewStyle = {
  backgroundColor: colors.card,
  borderRadius: radius.card,
  borderWidth: 1,
  borderColor: colors.border,
};
