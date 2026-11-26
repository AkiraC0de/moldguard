import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Icon, Label, ink } from './ui';
import { useThemeStyles } from './theme';

function MapPreview({ approximate }) {
  return <Svg viewBox="0 0 120 110" width="100%" height="100%" accessible={false}>
    <Rect width="120" height="110" fill="#E6EBED" />
    <Path d="M0 71 31 65 53 110H0z" fill="#DDE8D8" />
    <Path d="M67 5h53v47L86 37z M82 82l38 9v19H73z" fill="#EDE8DA" />
    <Path d="M-8 89 130 19M15-10l72 128M-8 38l139 54" stroke="#FFF" strokeWidth="7" fill="none" />
    <Path d="M0 19 18 8m79 95 23-13M99 0l14 27 7 3" stroke="#BACFDF" strokeWidth="2" fill="none" />
    <Circle cx="60" cy="55" r={approximate ? 28 : 11} fill="#368FDE" opacity={0.19} />
    <Circle cx="60" cy="55" r="5" fill="#277EC4" stroke="#FFF" strokeWidth="2" />
  </Svg>;
}

export default function PairingLocationPrompt({ onAllow, onDeny }) {
  const styles = useThemeStyles(baseStyles);
  const [accuracy, setAccuracy] = useState(null);
  return <Modal transparent animationType="fade" onRequestClose={onDeny}>
    <View style={styles.backdrop}>
      <View style={styles.panel} accessibilityViewIsModal>
        <ScrollView contentContainerStyle={styles.content} bounces={false}>
          <View style={styles.pin}><Icon name="Location" size={29} /></View>
          <Label size={12} weight={600} color="#36729C">MoldGuard pairing preview</Label>
          <Label size={17} weight={700} style={styles.center} accessibilityRole="header">Allow location access for pairing?</Label>
          <View style={styles.choices}>
            {['Precise', 'Approximate'].map(option => <Pressable key={option} accessibilityRole="radio"
              accessibilityState={{ checked: accuracy === option }} onPress={() => setAccuracy(option)} style={styles.choice}>
              <View style={[styles.map, accuracy === option && styles.selected]}><MapPreview approximate={option === 'Approximate'} /></View>
              <Label size={12} weight={accuracy === option ? 700 : 500} color={accuracy === option ? '#236BA5' : ink}>{option}</Label>
            </Pressable>)}
          </View>
          <Pressable style={styles.primary} accessibilityRole="button" onPress={onAllow}>
            <Label size={13} weight={700} color="#FFFFFF">While using the app</Label>
          </Pressable>
          <Pressable style={styles.secondary} accessibilityRole="button" onPress={onAllow}>
            <Label size={13} weight={600} color="#236BA5">Allow this time only</Label>
          </Pressable>
          <Pressable style={styles.secondary} accessibilityRole="button" onPress={onDeny}>
            <Label size={13} weight={600}>Deny</Label>
          </Pressable>
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const baseStyles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', paddingHorizontal: 14,
    paddingBottom: 24, backgroundColor: 'rgba(19, 35, 48, 0.36)' },
  panel: { width: '100%', maxWidth: 430, maxHeight: '91%', borderRadius: 23, backgroundColor: '#FFFFFF', overflow: 'hidden' },
  content: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 12, alignItems: 'center', gap: 8 },
  pin: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#EAF3FA', alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  choices: { flexDirection: 'row', gap: 21, marginVertical: 12 },
  choice: { width: '42%', maxWidth: 120, alignItems: 'center', gap: 6 },
  map: { width: '100%', aspectRatio: 1.08, borderWidth: 2, borderColor: 'transparent', borderRadius: 10, overflow: 'hidden' },
  selected: { borderColor: '#2798DB' },
  primary: { width: '100%', minHeight: 44, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: ink },
  secondary: { width: '100%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
