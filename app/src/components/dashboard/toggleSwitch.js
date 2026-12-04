import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from './theme';
import { ink } from './ui';

export default function ToggleSwitch({ value, onPress, accessibilityLabel, style }) {
  const { dark } = useTheme();
  const trackColor = value ? (dark ? '#F8FBFD' : ink) : (dark ? '#485E72' : '#CBD8E4');
  const thumbColor = dark && value ? ink : '#FFF';

  return <Pressable
    accessibilityRole="switch"
    accessibilityLabel={accessibilityLabel}
    accessibilityState={{ checked: value }}
    aria-checked={value}
    hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
    onPress={onPress}
    style={[styles.track, { backgroundColor: trackColor }, value && styles.on, style]}
  >
    <View pointerEvents="none" style={[styles.thumb, { backgroundColor: thumbColor }]} />
  </Pressable>;
}

const styles = StyleSheet.create({
  track: { width: 34, height: 20, borderRadius: 10, paddingHorizontal: 3, justifyContent: 'center', alignItems: 'flex-start' },
  on: { alignItems: 'flex-end' },
  thumb: { width: 14, height: 14, borderRadius: 7 },
});
