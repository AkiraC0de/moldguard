import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Label } from './ui';

export default function ProfileAvatar({ name, source, size, style }) {
  const initial = Array.from(name?.trim() || '?')[0].toLocaleUpperCase();
  return <View accessible={false} importantForAccessibility="no-hide-descendants"
    style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, style]}>
    {source
      ? <Image source={source} style={styles.photo} resizeMode="cover" accessible={false} />
      : <Label size={Math.round(size * 0.45)} weight={700} color="#FFFFFF">{initial}</Label>}
  </View>;
}

const styles = StyleSheet.create({
  circle: { backgroundColor: '#286498', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  photo: { width: '100%', height: '100%' },
});
