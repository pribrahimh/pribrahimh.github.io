import { useColorScheme } from 'react-native';

const light = {
  bg: '#F3F5F4',
  surface: '#FFFFFF',
  surfaceAlt: '#EAF1EF',
  border: '#D9E2DF',
  text: '#13201D',
  muted: '#5E6E69',
  primary: '#0B5D52',
  primaryText: '#FFFFFF',
  primarySoft: '#DCEFEA',
  accent: '#C9962B',
  positive: '#137A3E',
  negative: '#B42318',
  negativeSoft: '#FDECEA',
  warningSoft: '#FFF4DC',
  hero: '#0B5D52',
  heroText: '#FFFFFF',
  heroMuted: '#B8DCD4',
};

const dark: typeof light = {
  bg: '#0C1312',
  surface: '#152120',
  surfaceAlt: '#1C2B29',
  border: '#2A3A37',
  text: '#E8F0EE',
  muted: '#93A6A1',
  primary: '#4FC2AE',
  primaryText: '#062421',
  primarySoft: '#183D37',
  accent: '#E5B85A',
  positive: '#5ACB86',
  negative: '#F2877D',
  negativeSoft: '#3A1D1A',
  warningSoft: '#3A3018',
  hero: '#10403A',
  heroText: '#F2FBF9',
  heroMuted: '#9FCFC5',
};

export type Colors = typeof light;

/** Series colours for charts, readable on both themes. */
export const CATEGORY_COLORS: Record<string, string> = {
  Bills: '#2F7D95',
  Groceries: '#3E9B5F',
  'Eating out': '#D9822B',
  Transport: '#7A5CC4',
  Shopping: '#C4506E',
  Entertainment: '#C9A227',
  Transfers: '#5B7C8D',
  Other: '#8A8F8E',
  Income: '#137A3E',
  Savings: '#2A9D8F',
};

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };
export const font = {
  small: 13,
  body: 16,
  title: 20,
  heading: 26,
  hero: 36,
};

export function useColors(): Colors {
  return useColorScheme() === 'dark' ? dark : light;
}

export function useIsDark() {
  return useColorScheme() === 'dark';
}
