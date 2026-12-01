import type { ViewStyle } from 'react-native';

import { colors } from './colors';

// Spacing sits on a 4-point grid.
export const spacing = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 } as const;

export const radii = { sm: 12, md: 16, lg: 24, pill: 999 } as const;

// Mobile touch-target floor from the layout guardrails.
export const minTouchTarget = 48;

// Depth replaces the 1px beige border: a soft warm shadow at two levels,
// plus a tinted glow under the primary action.
export const elevation = {
  card: {
    elevation: 2,
    shadowColor: colors.shadow,
    shadowOffset: { height: 2, width: 0 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  raised: {
    elevation: 10,
    shadowColor: colors.shadow,
    shadowOffset: { height: 10, width: 0 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
  },
  action: {
    elevation: 4,
    shadowColor: colors.action[600],
    shadowOffset: { height: 6, width: 0 },
    shadowOpacity: 0.28,
    shadowRadius: 14,
  },
} as const satisfies Record<string, ViewStyle>;

export const motion = {
  pressIn: 90,
  pressOut: 150,
  screen: 200,
  pressScale: 0.97,
} as const;
