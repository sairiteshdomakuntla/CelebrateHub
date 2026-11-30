export type EventType =
  | 'BIRTHDAY' | 'WEDDING' | 'ENGAGEMENT' | 'BABY_SHOWER'
  | 'ANNIVERSARY' | 'HOUSEWARMING' | 'FESTIVAL' | 'CORPORATE' | 'OTHER';

/**
 * Per-event accent. Screens stay on the neutral light canvas; only the hero
 * band, key buttons and highlights pick up the event colour. Every gradient
 * pair is dark enough to carry white text.
 */
export type EventTheme = {
  bg: string;
  surface: string;
  surfaceRaised?: string;
  gradient: readonly [string, string];
  accent: string;
  /** Tinted background for chips and soft fills */
  soft: string;
  label: string;
};

const base = { bg: '#F6F5F2', surface: '#FFFFFF', surfaceRaised: '#F1EFEB' };

export const eventThemes: Record<EventType, EventTheme> = {
  BIRTHDAY:     { ...base, gradient: ['#D23A5F', '#A8284A'], accent: '#D23A5F', soft: '#FBE9EE', label: 'Birthday' },
  WEDDING:      { ...base, gradient: ['#9E2B3E', '#6E1D2B'], accent: '#9E2B3E', soft: '#F7E7EA', label: 'Wedding' },
  ENGAGEMENT:   { ...base, gradient: ['#B8456B', '#8A2F50'], accent: '#B8456B', soft: '#F9E9EF', label: 'Engagement' },
  BABY_SHOWER:  { ...base, gradient: ['#2C8C88', '#1E6865'], accent: '#2C8C88', soft: '#E4F3F2', label: 'Baby shower' },
  ANNIVERSARY:  { ...base, gradient: ['#8E2F4F', '#651F37'], accent: '#8E2F4F', soft: '#F5E7EC', label: 'Anniversary' },
  HOUSEWARMING: { ...base, gradient: ['#B5542F', '#874022'], accent: '#B5542F', soft: '#F8ECE5', label: 'Housewarming' },
  FESTIVAL:     { ...base, gradient: ['#C8580E', '#97410A'], accent: '#C8580E', soft: '#FBEDE2', label: 'Festival' },
  CORPORATE:    { ...base, gradient: ['#2D5BBF', '#1F428F'], accent: '#2D5BBF', soft: '#EAF0FC', label: 'Corporate' },
  OTHER:        { ...base, gradient: ['#D23A5F', '#A8284A'], accent: '#D23A5F', soft: '#FBE9EE', label: 'Celebration' },
};
