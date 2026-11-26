import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Label, muted } from './ui';
import { useThemeStyles } from './theme';
import { sharedStyles as baseSharedStyles } from './sharedStyles';
import SwipeableSheet from './swipeableSheet';

const modes = [
  ['Eco', 'Leaf', 'Energy saving', 'Prioritizes lower energy use.'],
  ['Balanced', 'Sliders', 'Everyday comfort', 'Balances drying and energy use.'],
  ['High Power', 'Bars', 'Faster drying', 'Boosts drying for 2 hours, then returns to your previous mode.'],
];

export default function DehumidifierMode({ value, canBoost, onSave, onClose }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  const [draft, setDraft] = useState(value);
  return <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={[sharedStyles.alertBackdrop, styles.backdrop]}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close dehumidifier modes" />
      <SwipeableSheet onDismiss={onClose}>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.heading}>
            <View style={styles.icon}><Icon name="Bolt" color="#2E83B7" size={25} /></View>
            <View style={styles.fill}>
              <Label size={19} weight={700} accessibilityRole="header">Dehumidifier mode</Label>
              <Label size={10} color={muted}>Choose your humidity control profile</Label>
            </View>
          </View>
          <Label size={12} color={muted}>Balance energy use and drying priority.</Label>
          <View accessibilityRole="radiogroup" style={styles.options}>
            {modes.map(([name, icon, subtitle, description]) => <Pressable key={name} accessibilityRole="radio"
              accessibilityLabel={name === 'Eco' ? 'Eco, recommended' : name} disabled={name === 'High Power' && !canBoost} accessibilityState={{ checked: draft === name, disabled: name === 'High Power' && !canBoost }} onPress={() => setDraft(name)}
              style={[styles.option, draft === name && styles.selected]}>
              <View style={styles.optionTop}>
                <View style={styles.optionIcon}><Icon name={icon} color="#2E83B7" size={21} /></View>
                <View style={styles.fill}>
                  <View style={styles.nameRow}>
                    <Label size={14} weight={700}>{name}</Label>
                    {name === 'Eco' && <Label size={8} weight={700} color="#247B50" style={styles.recommended}>Recommended</Label>}
                  </View>
                  <Label size={10} weight={700} color={muted}>{subtitle}</Label>
                </View>
                <View style={[styles.radio, draft === name && styles.radioSelected]}>
                  {draft === name && <View style={styles.radioDot} />}
                </View>
              </View>
              <Label size={11} color={muted}>{name === 'High Power' && !canBoost ? 'Turn on dehumidifier power to start a boost.' : description}</Label>
            </Pressable>)}
          </View>
          <Label size={10} color={muted} style={styles.note}>Your humidity limits and tank protection still apply.</Label>
          <Pressable accessibilityRole="button" style={styles.save} onPress={() => onSave(draft)}>
            <Label size={13} weight={700} color="#FFF">Save mode</Label>
          </Pressable>
        </ScrollView>
      </SwipeableSheet>
    </View>
  </Modal>;
}
const baseStyles = StyleSheet.create({
  backdrop: { justifyContent: 'flex-end', alignItems: 'center' },
  content: { paddingHorizontal: 22, paddingBottom: 24, gap: 17 },
  heading: { flexDirection: 'row', gap: 13, alignItems: 'center' },
  fill: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  recommended: { backgroundColor: '#DFF3EA', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 1, overflow: 'hidden' },
  icon: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#E7F3FC', alignItems: 'center', justifyContent: 'center' },
  options: { gap: 10 },
  option: { borderRadius: 15, padding: 12, gap: 15, borderWidth: 1, borderColor: '#CDDFEC', backgroundColor: '#FFF' },
  selected: { backgroundColor: '#EAF4FC', borderColor: '#2E83B7' },
  optionTop: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  optionIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: '#E5F2FA', alignItems: 'center', justifyContent: 'center' },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#AEC9DB', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: '#2E83B7' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#2E83B7' },
  note: { marginVertical: 4 },
  save: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2F4157' },
});

