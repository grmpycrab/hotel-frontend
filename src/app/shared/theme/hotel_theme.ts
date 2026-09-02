import { hotelColors, hotelColorsDark } from './hotel_colors';

export type HotelThemeMode = 'light' | 'dark';

export const hotelTheme = {
  light: hotelColors,
  dark: hotelColorsDark,
  getPalette(mode: HotelThemeMode = 'light') {
    return mode === 'dark' ? hotelColorsDark : hotelColors;
  },
  getCssVariables(mode: HotelThemeMode = 'light') {
    const palette = this.getPalette(mode);

    return {
      '--hotel-primary': palette.primary,
      '--hotel-secondary': palette.secondary,
      '--hotel-accent': palette.accent,
      '--hotel-background': palette.background,
      '--hotel-background-accent': palette.background_accent
    } as const;
  }
};
