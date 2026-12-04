import { useForeground } from './theme';
import React from 'react';
import { Text } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export const ink = '#2F4156';
// 4.9:1 on white so muted body copy stays readable at small sizes.
export const muted = '#5F7386';

const icons = {
  Home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  Devices: 'M5 22V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v17z M5 17h14 M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  Leaf: 'M20 3C8 1 2 8 6 16c7 6 16-1 14-13z M5 20 16 8',
  Sliders: 'M4 7h16 M4 17h16 M9 4v6 M15 14v6',
  Bars: 'M4 20v-4 M9 20V12 M14 20V8 M19 20V4',
  Waves: 'M3 7q4-5 9 0t9 0 M3 12q4-5 9 0t9 0 M3 17q4-5 9 0t9 0',
  Camera: 'M3 7h4l2-3h6l2 3h4v13H3z M16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
  ChevronRight: 'm9 5 7 7-7 7',
  Pod: 'M5 5a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2z M8 6h8 M8 9h8 M5 13h14 M12 16v2 M8 21v1 M16 21v1',
  Analytics: 'M2 22V11h6v11z M9 22V3h6v19z M16 22V8h6v14z',
  Me: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21v-2c0-5 16-5 16 0v2z',
  Trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 10v7 M14 10v7',
  Plus: 'M12 5v14M5 12h14',
  Search: 'm16 16 5 5 M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0z',
  Rain: 'M6 14a4 4 0 0 1-1-8 6 6 0 0 1 11-1 5 5 0 0 1 1 9z M8 17l-2 2m7-2-2 2m7-2-2 2m-3 2-1 1',
  Bell: 'M6 17h12l-2-3V9a4 4 0 0 0-8 0v5z M10 20h4 M12 3v2',
  Drop: 'M12 3c-2 4-6 7-6 11a6 6 0 0 0 12 0c0-4-4-7-6-11z',
  Risk: 'M12 3 22 21H2z M12 9v5 M12 17v1',
  Shield: 'M12 2 4 5v6c0 5 3.3 8.6 8 11 4.7-2.4 8-6 8-11V5z M8 12l2.5 2.5L16 9',
  Timer: 'M12 7v5l3 2 M4 5l3-3m10 0 3 3 M21 13a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  SoundOn: 'M3 9v6h4l5 4V5L7 9z M15 8a6 6 0 0 1 0 8 M18 5a10 10 0 0 1 0 14',
  SoundOff: 'M3 9v6h4l5 4V5L7 9z m12 2 5-2m-5 6 5 2',
  Info: 'M12 10v6m0-9v.1 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
  ShieldOutline: 'M12 2 4 5v6c0 5 3.3 8.6 8 11 4.7-2.4 8-6 8-11V5z',
  DropOutline: 'M12 3c-2 4-6 7-6 11a6 6 0 0 0 12 0c0-4-4-7-6-11z',
  Signal: 'M19 5a10 10 0 0 1 0 14M5 5a10 10 0 0 0 0 14m11-11a6 6 0 0 1 0 8M8 8a6 6 0 0 0 0 8m6-4a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  CheckCircle: 'm7 12 3 3 7-7 M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
  Moon: 'M20.5 15A9 9 0 0 1 9 3.5 9 9 0 1 0 20.5 15z',
  Lock: 'M6 11h12v10H6z M8 11V7a4 4 0 1 1 8 0v4 M12 15v2',
  Wind: 'M3 8h11a2 2 0 1 0-2-2 M2 12h17a2 2 0 1 1-2 2 M4 16h8a2 2 0 1 1-2 2',
  Wifi: 'M2 8a15 15 0 0 1 20 0m-17 4a10 10 0 0 1 14 0m-10 4a5 5 0 0 1 6 0m-3 3v.1',
  Bluetooth: 'M6 6l12 12-6 4V2l6 4L6 18',
  Logout: 'M10 4H4v16h6m3-12 4 4-4 4m-5-4h13',
  Eye: 'M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  QR: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h-3z M17 21h4v-4m0-3v1m-7 5v1 M6 6v1m11-1v1M6 17v1',
  Location: 'M20 9c0 6-8 12-8 12S4 15 4 9a8 8 0 1 1 16 0z M15 9a3 3 0 1 0-6 0 3 3 0 0 0 6 0z',
  Back: 'm15 5-7 7 7 7',
  Power: 'M12 2v9 M7 5a8 8 0 1 0 10 0',
  Bolt: 'm13 2-9 12h7l-1 8 10-12h-7z',
  Temperature: 'M10 14V5a2 2 0 1 1 4 0v9a4 4 0 1 1-4 0z M12 12v6',
  Settings: 'm10 2-.8 2.7-2 .9-2.6-1.1-2 3.4 2 1.9v2.4l-2 1.9 2 3.4 2.6-1.1 2 .9.8 2.7h4l.8-2.7 2-.9 2.6 1.1 2-3.4-2-1.9V10l2-1.9-2-3.4-2.6 1.1-2-.9L14 2z M15 11a3 3 0 1 0-6 0 3 3 0 0 0 6 0z',
};

export function Icon({ name, size = 22, color = ink }) {
  color = useForeground(color);
  return <Svg width={size} height={size} viewBox="0 0 24 24">
    <Path d={icons[name]} fill={name === 'Drop' ? color : 'none'} stroke={color} strokeWidth={2}
      strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

export function Label({ children, size = 12, color = ink, weight = 500, style, ...props }) {
  color = useForeground(color);
  const fontFamily = { 400: 'Poppins_400Regular', 500: 'Poppins_500Medium', 600: 'Poppins_600SemiBold', 700: 'Poppins_700Bold' }[weight];
  return <Text {...props} style={[{ color, fontSize: size, fontFamily, includeFontPadding: false }, style]}>{children}</Text>;
}
