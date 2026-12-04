import { useThemeStyles } from '../components/dashboard/theme';
import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import SwipeableSheet from '../components/dashboard/swipeableSheet';
import { Icon, Label, ink } from '../components/dashboard/ui';
import { PreviewNotice } from '../components/dashboard/dailyAnalytics';
import { sharedStyles } from '../components/dashboard/sharedStyles';

export default function MeConnection({ mode, devices, selectedId, onSave, onClose }) {
  const styles = useThemeStyles(baseStyles);
  const [choice, setChoice] = useState(mode);
  const [pairing, setPairing] = useState(false);
  const [selected, setSelected] = useState(devices.find(pod => pod.id === selectedId)?.id ?? devices[0]?.id);
  const [showTip, setShowTip] = useState(false);
  const close = () => pairing ? setPairing(false) : onClose();
  return <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close connection settings" onPress={onClose} />
      <SwipeableSheet style={styles.sheet} onDismiss={onClose}>
        <ScrollView bounces={false} contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <View style={styles.icon}><Icon name={pairing ? 'Bluetooth' : 'Wifi'} color="#357DB4" size={22} /></View>
            <View style={styles.fill}>
              <Label size={18} weight={700}>{pairing ? 'Bluetooth preview' : 'Connection mode (preview)'}</Label>
              <Label size={10} color="#657D96">{pairing ? 'Choose one pod from this preview list' : 'Preview how you connect to your pods'}</Label>
            </View>
          </View>
          <PreviewNotice>Preview only — no Bluetooth scan or online connection is made, and readings come from the sample feed.</PreviewNotice>
          <Label size={11} color="#657D96">{pairing ? 'Choose a pod below. No Bluetooth scan is performed in this preview.' : 'Preview online or Bluetooth mode. Neither mode connects to physical hardware in this build.'}</Label>
          {pairing ? <>
            <Label size={11} color="#237469" style={styles.bluetooth}>● Bluetooth preview</Label>
            <Label size={10} weight={700}>PODS IN THIS PREVIEW ({devices.length})</Label>
            {devices.map(pod => <Choice key={pod.id} title={pod.name} subtitle={pod.room} selected={selected === pod.id} onPress={() => setSelected(pod.id)} />)}
            {!devices.length && <Label size={11}>No pods are available in this preview.</Label>}
            <Label size={11} style={styles.note}>Bluetooth preview limits the device list to one pod at a time.</Label>
            <Pressable accessibilityRole="button" onPress={() => setShowTip(!showTip)} style={styles.textButton}>
              <Label color="#357DB4" size={11}>Can’t find your pod?</Label>
            </Pressable>
            {showTip && <Label size={11} color="#657D96">This preview lists pods already in My Devices; it does not scan for nearby hardware.</Label>}
          </> : <>
            <Label size={10} weight={700}>CONNECTION PREFERENCE</Label>
            <Choice title="Online mode" subtitle="Preview managing all pods; history is not synced and weather is sample data."
              selected={choice === 'online'} onPress={() => setChoice('online')} />
            <Choice title="Bluetooth mode" subtitle="Preview managing one pod at a time; readings come from the sample feed."
              selected={choice === 'bluetooth'} onPress={() => setChoice('bluetooth')} />
            {choice === 'online' && <Label size={11} style={styles.note}>Choose Bluetooth mode to pick one pod in this preview.</Label>}
          </>}
          <Pressable accessibilityRole="button" style={[styles.button, pairing && !selected && styles.disabled]} disabled={pairing && !selected}
            onPress={() => {
              if (pairing) onSave('bluetooth', selected);
              else if (choice === 'bluetooth') setPairing(true);
              else onSave('online', null);
            }}>
            <Label size={12} color="#FFF" weight={700}>{pairing ? 'Use selected pod (preview)' : choice === 'bluetooth' ? 'Choose a pod (preview)' : 'Save preference'}</Label>
          </Pressable>
          {pairing && <Pressable accessibilityRole="button" onPress={close} style={styles.textButton}><Label size={11} color="#657D96">Back to connection mode</Label></Pressable>}
        </ScrollView>
      </SwipeableSheet>
    </View>
  </Modal>;
}

function Choice({ title, subtitle, selected, onPress }) {
  const styles = useThemeStyles(baseStyles);
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress}
    style={[styles.choice, selected && styles.selected]}>
    <Label size={18} color="#347AB0">{selected ? '◉' : '○'}</Label>
    <View style={styles.fill}>
      <Label size={13} weight={700}>{title}</Label>
      <Label size={10} color="#657D96">{subtitle}</Label>
    </View>
    {selected && <Label size={9} weight={600} color="#23669B">Selected</Label>}
  </Pressable>;
}

const baseStyles = StyleSheet.create({
  backdrop: { ...sharedStyles.alertBackdrop, justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '94%' },
  content: { paddingHorizontal: 19, paddingBottom: 18, paddingTop: 4, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  icon: { width: 39, height: 39, borderRadius: 11, backgroundColor: '#E5F2FC', alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 61, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: '#DCE7EF' },
  selected: { backgroundColor: '#EBF4FC', borderColor: '#4E97CB' },
  note: { overflow: 'hidden', borderRadius: 11, padding: 11, backgroundColor: '#F0F5F8' },
  bluetooth: { overflow: 'hidden', backgroundColor: '#EAF7EF', padding: 10, borderRadius: 10 },
  button: { minHeight: 43, borderRadius: 11, backgroundColor: ink, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
  textButton: { alignItems: 'center', paddingVertical: 4 },
});
