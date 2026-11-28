/**
 * CelebrateHub design tokens — light, warm-neutral system.
 *
 * One brand colour (rani pink) for primary actions and selection, marigold
 * only for ratings, and quiet neutrals everywhere else. Status colours are
 * separate from brand colours so "error" never looks like "primary".
 */
export const colors = {
  bg: '#F6F5F2',
  surface: '#FFFFFF',
  surfaceRaised: '#F1EFEB',
  border: '#E6E3DD',
  borderStrong: '#D6D2CA',

  text: '#18171C',
  textMuted: '#5F5C66',
  textFaint: '#8E8B95',

  primary: '#D23A5F',
  primaryPressed: '#B42E4F',
  primarySoft: '#FBE9EE',
  primarySoftBorder: '#F4CCD7',
  onPrimary: '#FFFFFF',

  /** Ink button / dark surfaces (e.g. hero panels) */
  ink: '#18171C',
  onInk: '#FFFFFF',

  secondary: '#D23A5F',
  accent: '#E9A23B',
  accentText: '#A86E00',
  onAccent: '#18171C',

  disabledBg: '#ECEAE6',
  disabledText: '#A4A1A9',
  overlay: 'rgba(24,23,28,0.45)',
  gradient: ['#D23A5F', '#B42E4F'] as const,

  status: {
    success: { bg: '#E6F4EC', fg: '#1E7F55', border: '#C5E6D3' },
    warning: { bg: '#FDF3DE', fg: '#8F5D00', border: '#F2DDA8' },
    error: { bg: '#FCEBEE', fg: '#C0354F', border: '#F5C6D0' },
    info: { bg: '#EAF0FC', fg: '#2D5BBF', border: '#C9D7F4' },
  },
} as const;

export type ColorTokens = typeof colors;
