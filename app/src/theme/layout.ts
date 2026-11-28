export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 } as const;
export const radius = { sm: 8, md: 12, lg: 16, hero: 20, pill: 999 } as const;
export const size = { touch: 44, input: 52, button: 52 } as const;

/** Soft, neutral elevation — used sparingly (sheets, floating bars). */
export const shadow = {
  card: {
    shadowColor: '#18171C',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
  raised: {
    shadowColor: '#18171C',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 4,
  },
} as const;
