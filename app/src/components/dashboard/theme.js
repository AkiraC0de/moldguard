import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { AccessibilityInfo, StatusBar as NativeStatusBar, TextInput as NativeTextInput } from 'react-native';
import { LinearGradient as ExpoGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

const preferenceKey = 'moldguard.darkMode';
const Theme = createContext({ dark: false, setDark: () => {} });

// Shared layout and type tokens keep tablet widths and touch targets consistent.
export const layout = {
  maxContentWidth: 560,
  maxFormWidth: 420,
  minTouch: 44,
  gutter: 18,
};

export const typeScale = {
  caption: 11,
  body: 13,
  title: 16,
  display: 22,
};


export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(null);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(preferenceKey).then(value => {
      if (active) setPreference(current => current ?? (value === 'true'));
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const value = useMemo(() => ({
    dark: preference === true,
    setDark(next) {
      setPreference(next);
      AsyncStorage.setItem(preferenceKey, String(next)).catch(() => {});
    },
  }), [preference]);

  return <Theme.Provider value={value}>{children}</Theme.Provider>;
}

export function useTheme() {
  return useContext(Theme);
}

// Modal transitions should not animate for people who ask for reduced motion.
export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReduced(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      if (active) setReduced(value);
    });
    return () => { active = false; subscription?.remove?.(); };
  }, []);
  return reduced;
}

const darkColors = {
  canvas: '#111D2A',
  surface: '#1B2A39',
  raised: '#223548',
  tint: '#2A4257',
  border: '#40576B',
  text: '#F1F6FA',
  muted: '#B8C9D8',
};

function rgb(color) {
  if (typeof color !== 'string' || !/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(color)) return null;
  const hex = color.slice(1);
  const full = hex.length === 3 ? [...hex].map(channel => channel.repeat(2)).join('') : hex;
  return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16));
}

export function useForeground(color) {
  return foreground(color, useTheme().dark);
}

function foreground(color, dark) {
  const channels = dark && rgb(color);
  if (!channels) return color;
  const max = Math.max(...channels);
  const min = Math.min(...channels);
  if (min > 185) return color;
  if (max - min <= 48) return max <= 105 ? darkColors.text : darkColors.muted;
  return '#' + channels.map(channel => Math.round(channel + (255 - channel) * 0.4).toString(16).padStart(2, '0')).join('');
}

function background(color, property, name) {
  if (color === 'white') color = '#FFF';
  const channels = rgb(color);
  if (!channels) return color;
  const [r, g, b] = channels;
  if (property.includes('border') && Math.min(...channels) >= 170) return darkColors.border;
  if (Math.min(...channels) < 170) {
    if (Math.max(...channels) < 120 && b > r && b - r < 53) return darkColors.tint;
    return color;
  }
  if (/thumb|handle|swatch|qrArtwork/i.test(name) && !/sheet|grab/i.test(name)) return color;
  if (r - b > 18) return '#473522';
  if (g - r > 19 && g > b) return '#213E37';
  if (b - r > 18) return darkColors.tint;
  return r >= 248 && g >= 248 && b >= 248 ? darkColors.surface : darkColors.raised;
}

export function useThemeStyles(styles) {
  const { dark } = useTheme();
  return useMemo(() => {
    if (!dark) return styles;
    return Object.fromEntries(Object.entries(styles).map(([name, style]) => [
      name,
      /^dark[A-Z]/.test(name) ? style : Object.fromEntries(Object.entries(style).map(([key, color]) => [
        key,
        key === 'color' ? foreground(color, true) :
          key === 'backgroundColor' || /^border.*Color$/.test(key) ? background(color, key, name) : color,
      ])),
    ]));
  }, [dark, styles]);
}

export function LinearGradient({ colors, preserveColors, surface, ...props }) {
  const { dark } = useTheme();
  const darkGradient = dark && !preserveColors
    ? colors.map((color, index) => index === colors.length - 1 ? (surface ? darkColors.surface : darkColors.canvas) : darkColors.raised)
    : colors;
  return <ExpoGradient {...props} colors={darkGradient} />;
}

export function StatusBar({ barStyle, ...props }) {
  const { dark } = useTheme();
  return <NativeStatusBar {...props} barStyle={dark ? 'light-content' : barStyle} />;
}


export function useSurface() {
  const { dark } = useTheme();
  return color => dark ? background(color, 'backgroundColor', '') : color;
}

export function TextInput({ placeholderTextColor, keyboardAppearance, ...props }) {
  const { dark } = useTheme();
  return <NativeTextInput {...props}
    placeholderTextColor={dark ? darkColors.muted : placeholderTextColor}
    keyboardAppearance={dark ? 'dark' : keyboardAppearance} />;
}

