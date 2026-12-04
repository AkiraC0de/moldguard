import { TextInput, useThemeStyles } from './theme';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Label, ink, muted } from './ui';
import { PreviewNotice } from './dailyAnalytics';
import { sharedStyles as baseSharedStyles } from './sharedStyles';
import SwipeableSheet from './swipeableSheet';

export default function AlertSettings({ settings, onChange, onClose }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  const { height } = useWindowDimensions();
  const threshold = settings.threshold ?? 60;
  const [draft, setDraft] = useState(String(threshold));
  const [thresholdError, setThresholdError] = useState(false);

  function saveThreshold() {
    const value = Number(draft);
    if (!/^\d{2}$/.test(draft) || value < 20 || value > 80) {
      setDraft(String(threshold));
      setThresholdError(true);
      return;
    }
    if (value !== threshold) onChange('threshold', value);
  }

  function close() {
    saveThreshold();
    onClose();
  }

  return <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent
    visible onRequestClose={close}>
  <KeyboardAvoidingView style={sharedStyles.alertBackdrop}
    behavior={Platform.select({ ios: 'padding', android: 'height' })}>
  <View style={styles.alertViewport} accessibilityViewIsModal onAccessibilityEscape={close}>
    <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button"
      accessibilityLabel="Close alert settings" onPress={close} />
    <SwipeableSheet style={{ height: Math.round(height * 0.5) }} onDismiss={close}>
      <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.alertContent}>
      <Svg width={66} height={68} viewBox="0 0 72 76" accessible={false}>
        <Path d="M34 13a18 18 0 0 0-17 18v23h-7v7h56v-7h-7V32h-7v22H24V31a11 11 0 0 1 14-11V10a5 5 0 1 0-4 3zM31 65a7 7 0 0 0 14 0z" fill={ink} />
        <Circle cx={55} cy={16} r={11} fill={ink} />
      </Svg>
      <Label size={18} weight={700} accessibilityRole="header" style={sharedStyles.centerText}>Set Mold Risk Alerts</Label>
      <Label size={11} weight={400} style={sharedStyles.centerText}>Preview alert preferences for this pod.</Label>
      <PreviewNotice>Preview only — preferences are stored on this phone. No hardware buzzer, push notification, or device action is triggered.</PreviewNotice>
      <View style={styles.alertRows}>
        <View style={styles.alertRow}>
          <Label size={11}>Pod Buzzer (preview)</Label>
          <Switch accessibilityLabel="Pod Buzzer (preview)" value={settings.buzzer}
            onValueChange={value => onChange('buzzer', value)} trackColor={{ false: '#CBD6DD', true: ink }}
            thumbColor="#FFF" />
        </View>
        <View style={[styles.alertRow, sharedStyles.alertDivider]}>
          <Label size={11} color={muted}>High Mold Risk Alert (preview)</Label>
          <View style={styles.threshold}>
            <Label size={10}>{'>'}</Label>
            <TextInput value={draft} onChangeText={value => {
              setDraft(value.replace(/[^0-9]/g, ''));
              setThresholdError(false);
            }} onBlur={saveThreshold} maxLength={2} keyboardType="number-pad" returnKeyType="done"
              selectTextOnFocus accessibilityLabel="High mold risk threshold, 20 to 80 percent relative humidity"
              style={styles.thresholdInput} />
            <Label size={10}>% RH</Label>
          </View>
        </View>
        <View style={styles.alertRow}>
          <Label size={11}>Water Tank Full Alert (preview)</Label>
          <Switch accessibilityLabel="Water Tank Full Alert (preview)" value={settings.tank}
            onValueChange={value => onChange('tank', value)} trackColor={{ false: '#CBD6DD', true: ink }}
            thumbColor="#FFF" />
        </View>
      </View>
      {thresholdError && <Label size={10} color="#A22E36" accessibilityLiveRegion="polite">Enter a number from 20 to 80. The previous value was kept.</Label>}
      <Label size={9} weight={400} style={styles.alertFootnote}>Preview preferences are saved on this phone. No physical device or push delivery is connected.</Label>
      </ScrollView>
    </SwipeableSheet>
  </View>
  </KeyboardAvoidingView>
  </Modal>;
}

const baseStyles = StyleSheet.create({
  alertViewport: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  alertContent: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 8, paddingHorizontal: 24, paddingTop: 5, paddingBottom: 18 },
  alertRows: { alignSelf: 'stretch', marginTop: 8, paddingHorizontal: 11, paddingVertical: 4, borderRadius: 18, backgroundColor: '#F5F5F5' },
  alertRow: { flexDirection: 'row', minHeight: 40, justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  threshold: { width: 94, flexShrink: 0, minHeight: 30, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 7, backgroundColor: '#FFF', borderRadius: 5, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D7DCE0' },
  thresholdInput: { flex: 1, width: 0, minWidth: 24, paddingVertical: 0, paddingHorizontal: 2, fontFamily: 'Poppins_600SemiBold', fontSize: 12, color: ink, textAlign: 'center' },
  alertFootnote: { textAlign: 'center', marginTop: 8, maxWidth: 250 },
});
