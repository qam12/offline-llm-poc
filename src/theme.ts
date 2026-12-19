import { Platform } from 'react-native';

export const colors = {
  bg: '#1E1F21',
  surface: '#2A2B2E',
  surfaceHigh: '#34353A',
  userBubble: '#2E2F32',
  border: '#3A3B40',
  text: '#F2F2F2',
  muted: '#9A9A9A',
  accent: '#FFFFFF',
  onAccent: '#1E1F21',
  danger: '#F87171',
  success: '#4ADE80',
  warning: '#FBBF24',
  incognito: '#A78BFA',
} as const;

export const radii = { bubble: 14, composer: 20, icon: 10, pill: 10, card: 14 } as const;

export const fonts = {
  serif: Platform.select({ android: 'serif', ios: 'Georgia', default: 'serif' }),
} as const;

export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
