import { useSurface, useThemeStyles, LinearGradient, StatusBar } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import ToggleSwitch from '../components/dashboard/toggleSwitch';
import { Icon, Label, ink, muted } from '../components/dashboard/ui';
import DehumidifierMode from '../components/dashboard/dehumidifierMode';
import DeviceSettings from './deviceSettings';
import { sharedStyles as baseSharedStyles } from '../components/dashboard/sharedStyles';
import SwipeableSheet from '../components/dashboard/swipeableSheet';

const sensorPod = require('../../assets/moldguard/device.png');

const tourSteps = [
  ['Risk', 'Mold Risk Index', 'An estimate based on room conditions. A higher score means conditions are more favorable for mold growth.'],
  ['Drop', 'Humidity, temperature, and dew point', 'Humidity tells you how moist the air is. Dew point estimates the temperature at which moisture can start condensing.'],
  ['Waves', 'Dehumidifier controls', 'Use Power to switch dehumidification on or off. Use Mode to choose Eco, Balanced, or a temporary High Power boost.'],
  ['Power', 'Relay Indicator', 'Open means the relay is stopped. Closed means the relay is running.'],
];

const sensorReadings = {
  jessica: { name: 'Jessica Room Pod', risk: 20, humidity: '45', temperature: '25', dewPoint: '12.4', running: false,
    note: 'Infiltration warning: High outdoor moisture ingress. Keep windows closed.' },
  nads: { risk: 40, humidity: '60', temperature: '30.0', dewPoint: '21.0', running: true,
    note: 'Dehumidifying in progress. Target RH: 50%.' },
};

function SensorMetric({ title, value, source, icon }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={styles.sensorMetric}>
    <View style={styles.sensorMetricTitle}><Icon name={icon} size={14} color={icon === 'Bolt' ? '#D99119' : ink} />
      <Label size={10} weight={700}>{title}</Label></View>
    <Label size={20} weight={700}>{value}</Label>
    <Label size={9} color={muted} style={styles.sensorSource}>{source}</Label>
  </View>;
}

export default function SensorDetails({ device, onClose, onToggle, onDeviceChange, onRemove, backLabel = 'Back to My Devices' }) {
  const styles = useThemeStyles(baseStyles);
  const surface = useSurface();
  const sharedStyles = useThemeStyles(baseSharedStyles);
  const [confirmOff, setConfirmOff] = useState(false);
  const [modeOpen, setModeOpen] = useState(false);
  const [tourStep, setTourStep] = useState(() => device.pairedDay && !device.readingsTourSeen ? 0 : null);
  const readingsPending = device.readingsReadyAt > Date.now();
  function closeTour() {
    setTourStep(null);
    onDeviceChange(() => ({ readingsTourSeen: true }));
  }
  const mode = ['Eco', 'Balanced', 'High Power'].includes(device.dehumidifierMode) ? device.dehumidifierMode : 'Balanced';
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(0, Math.ceil((device.highPowerUntil - now) / 60000)) || 0;
  useEffect(() => {
    if (!device.highPowerUntil) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [device.highPowerUntil]);
  function saveMode(next) {
    const appliedAt = Date.now();
    onDeviceChange(current => {
      if (next !== 'High Power') return { dehumidifierMode: next, highPowerUntil: null, previousMode: null };
      if (!current.on || current.highPowerUntil > appliedAt) return {};
      return {
        dehumidifierMode: next,
        highPowerUntil: appliedAt + 2 * 60 * 60 * 1000,
        previousMode: current.dehumidifierMode === 'Eco' ? 'Eco' : current.previousMode ?? 'Balanced',
      };
    });
    setModeOpen(false);
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const reading = sensorReadings[device.id] ?? {
    risk: device.riskPercent, humidity: String(device.humidity), temperature: device.temperature != null ? Number(device.temperature).toFixed(1) : '25',
    dewPoint: '14.5', running: false, note: 'Sample readings for the newly added pod.',
  };
  const running = device.on && reading.running;
  const closeConfirmation = () => setConfirmOff(false);
  useEffect(() => {
    if (settingsOpen) return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => subscription.remove();
  }, [onClose, settingsOpen]);

  if (settingsOpen) return <DeviceSettings device={device} onChange={onDeviceChange}
    onRemove={onRemove} onClose={() => setSettingsOpen(false)} />;

  const arc = 'M16 96 A104 78 0 0 1 224 96';
  return <LinearGradient colors={['#FFF', '#C3D6E3']} style={sharedStyles.screen}>
    <StatusBar barStyle="light-content" />
    <ScrollView style={sharedStyles.screen} contentContainerStyle={styles.sensorPage}
      accessibilityElementsHidden={settingsOpen || confirmOff || modeOpen || tourStep !== null}
      importantForAccessibility={settingsOpen || confirmOff || modeOpen || tourStep !== null ? 'no-hide-descendants' : 'auto'}>
      <SafeAreaView edges={['top', 'left', 'right']} style={styles.sensorHeader}>
        <View style={styles.sensorToolbar}>
          <Pressable style={styles.sensorToolbarButton} accessibilityRole="button" accessibilityLabel={backLabel} onPress={onClose}>
            <Icon name="Back" color="#FFF" size={20} />
          </Pressable>
          <View style={styles.sensorHeading}>
            <Label size={19} weight={700} color="#FFF" accessibilityRole="header" style={sharedStyles.centerText}>{device.name === 'Jessica’s Room Pod' ? reading.name : device.name}</Label>
            <Label size={12} color="#EEF4F8" style={sharedStyles.centerText}>{device.room}</Label>
          </View>
          <Pressable style={styles.sensorToolbarButton} accessibilityRole="button" accessibilityLabel="Device settings" onPress={() => setSettingsOpen(true)}>
            <Icon name="Settings" color="#FFF" size={18} />
          </Pressable>
        </View>
        <Image source={sensorPod} resizeMode="contain" style={styles.sensorHero} accessible={false} />
      </SafeAreaView>
      <LinearGradient colors={['#FFFFFF', '#F5F9FC', '#C3D6E3']} locations={[0, 0.34, 1]} style={styles.sensorContent}>
        {device.pairedDay && <View style={styles.sensorControlRow}>
          <View style={styles.sensorControlCopy}>
            {readingsPending && <Label weight={600} accessibilityLiveRegion="polite">Collecting first readings</Label>}
          </View>
          {device.pairedDay && <Pressable accessibilityRole="button" onPress={() => setTourStep(0)}>
            <Label size={11} weight={700}>View readings tour</Label>
          </Pressable>}
        </View>}
        <LinearGradient surface colors={['#F5F8FA', '#EAF1F5']} style={styles.riskCard}>
          <Label size={12}>Mold Risk Index</Label>
          <View style={styles.riskMeter} accessible accessibilityLabel={`Mold Risk Index, ${readingsPending ? 'collecting readings' : reading.risk + ' percent, ' + device.risk + ' risk'}`}>
            <Svg width="100%" height="100%" viewBox="0 0 240 112" accessible={false}>
              <Path d={arc} fill="none" stroke={surface('#FFF')} strokeWidth={16} strokeLinecap="round" />
              {!readingsPending && <Path d={arc} fill="none" stroke={device.risk === 'Low' ? '#46B4A8' : '#FFC936'}
                strokeWidth={16} strokeLinecap="round" strokeDasharray={[reading.risk * 2.9, 360]} />}
            </Svg>
            <View style={styles.riskMeterText}>
              <Label size={42} weight={700} style={styles.riskPercent}>{readingsPending ? '—' : reading.risk + '%'}</Label>
              <Label size={11} weight={400}>{readingsPending ? 'Waiting for data' : device.risk + ' Risk'}</Label>
            </View>
          </View>
        </LinearGradient>
        <Label size={9} style={styles.sensorNote}>{readingsPending ? 'Readings will appear automatically about 10 minutes after pairing.' : device.pairedDay ? reading.note : '☀ Outdoor 82% RH | Indoor 80% RH | ' + reading.note}</Label>
        <View style={styles.sensorPair}>
          <SensorMetric title="RELATIVE HUMIDITY" value={readingsPending ? '—' : `${reading.humidity}% RH`} source="SHT41 sensor" icon="Drop" />
          <SensorMetric title="AMBIENT TEMP" value={readingsPending ? '—' : `${reading.temperature}°C`} source="SHT41 sensor" icon="Temperature" />
        </View>
        <SensorMetric title="SURFACE DEW POINT" value={readingsPending ? '—' : `${reading.dewPoint}°C`} source="Magnus–Tetens formula" icon="Bolt" />
        <View style={styles.sensorPair}>
          <SensorMetric title="TANK LEVEL" value={readingsPending ? '—' : `${device.water ?? '—'}%`} source={device.tankFull ? 'Tank full' : 'VL53L0X sensor'} icon="Drop" />
          <SensorMetric title="DEVICE FAULT" value={device.faultCode != null ? `Code ${device.faultCode}` : 'None'} source="Device state" icon="Risk" />
        </View>
        <View style={styles.sensorControls}>
          <View style={styles.sensorControlRow}>
            <Icon name="Bolt" size={18} />
            <View style={styles.sensorControlCopy}>
              <Label size={12} weight={600}>Dehumidifier Power</Label>
              <Label size={8} color={muted}>Direct relay control (Manual mode)</Label>
            </View>
            <ToggleSwitch value={device.on} accessibilityLabel="Dehumidifier Power"
              onPress={() => device.on ? setConfirmOff(true) : onToggle()} />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={"Dehumidifier mode, " + mode}
            onPress={() => setModeOpen(true)} style={[styles.sensorControlRow, styles.modeRow]}>
            <Icon name="Waves" size={18} />
            <View style={styles.sensorControlCopy}>
              <Label size={12} weight={600}>Dehumidifier Mode</Label>
              <Label size={8} color={muted}>Choose how your pod manages humidity</Label>
              <Label size={8} weight={600} style={styles.modeBadge}>{mode}</Label>
            </View>
            <Icon name="ChevronRight" size={18} color="#637E97" />
          </Pressable>
          {!!remaining && <View style={[styles.sensorControlRow, styles.modeRow]}>
            <View style={styles.sensorControlCopy}>
              <Label size={11} weight={600}>{remaining} min remaining</Label>
              <Label size={9} color={muted}>Returns to {device.previousMode ?? 'Balanced'}</Label>
            </View>
            <Pressable accessibilityRole="button" onPress={() => saveMode(device.previousMode ?? 'Balanced')}>
              <Label size={11} weight={700}>End boost</Label>
            </Pressable>
          </View>}
        </View>
        <View style={[styles.sensorControls, styles.relayCard]}>
          <View style={styles.sensorControlRow}>
            <Icon name="Power" size={18} color="#279F94" />
            <View style={styles.sensorControlCopy}>
              <Label size={12} weight={600}>Relay Indicator</Label>
              <Label size={8} color={muted}>Physical SSR state</Label>
            </View>
            <Label size={9} weight={700} color={running ? undefined : '#247B50'} style={[styles.relayBadge, !running && styles.relayStopped]}>
              {running ? 'CLOSED \u00B7 Running' : 'OPEN \u00B7 Stopped'}
            </Label>
          </View>
        </View>
      </LinearGradient>
    </ScrollView>
    {tourStep !== null && <Modal transparent animationType="fade" onRequestClose={closeTour}>
      <View style={[sharedStyles.alertBackdrop, styles.tourBackdrop]}>
        <View style={[styles.confirmPanel, styles.tourPanel]}>
          <Icon name={tourSteps[tourStep][0]} size={28} />
          <Label size={11} color={muted}>Readings tour · {tourStep + 1} of {tourSteps.length}</Label>
          <Label size={18} weight={700} accessibilityRole="header">{tourSteps[tourStep][1]}</Label>
          <Label size={13}>{tourSteps[tourStep][2]}</Label>
          <Pressable style={styles.confirmButton} accessibilityRole="button"
            onPress={tourStep === tourSteps.length - 1 ? closeTour : () => setTourStep(tourStep + 1)}>
            <Label size={13} weight={700}>{tourStep === tourSteps.length - 1 ? 'Done' : 'Next'}</Label>
          </Pressable>
          {tourStep < tourSteps.length - 1 && <Pressable style={styles.confirmButton} accessibilityRole="button" onPress={closeTour}>
            <Label size={12}>Skip tour</Label>
          </Pressable>}
        </View>
      </View>
    </Modal>}
    {modeOpen && <DehumidifierMode key={device.id} value={mode} canBoost={device.on} onClose={() => setModeOpen(false)} onSave={saveMode} />}
    {confirmOff && <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={closeConfirmation}>
      <View style={[sharedStyles.alertBackdrop, styles.confirmBackdrop]}>
        <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Cancel power change" onPress={closeConfirmation} />
        <SwipeableSheet style={styles.confirmPanel} onDismiss={closeConfirmation}>
          <View style={styles.confirmIcon}>
            <Icon name="Bolt" size={42} color="#2E83B7" />
          </View>
          <Label size={18} weight={700} style={sharedStyles.centerText} accessibilityRole="header">Turn Off Dehumidifier Power?</Label>
          <Label size={12} style={sharedStyles.centerText}>Turning off this disables the automatic dehumidifying process in your pod.</Label>
          <Pressable style={[styles.confirmButton, styles.cancelButton]} accessibilityRole="button" onPress={closeConfirmation}>
            <Label size={12}>No, Cancel</Label>
          </Pressable>
          <Pressable style={styles.confirmButton} accessibilityRole="button" onPress={() => { closeConfirmation(); onToggle(); }}>
            <Label size={12}>Continue</Label>
          </Pressable>
        </SwipeableSheet>
      </View>
    </Modal>}
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  tourPanel: { width: '100%', maxWidth: 420, paddingVertical: 24, backgroundColor: '#FFF', borderRadius: 20 },
  tourBackdrop: { justifyContent: 'center', alignItems: 'center', padding: 22 },
  sensorMetric: { flex: 1, backgroundColor: '#FFF', borderRadius: 10, borderColor: '#DBE7EE', borderWidth: 1, padding: 10, gap: 9 },
  sensorMetricTitle: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  sensorSource: { paddingTop: 4, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#D7E2E9' },
  sensorPage: { flexGrow: 1 },
  sensorHeader: { backgroundColor: '#303E52', alignItems: 'center', paddingTop: 9, paddingBottom: 31 },
  sensorToolbar: { width: '100%', maxWidth: 560, minHeight: 49, flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 8 },
  sensorToolbarButton: { width: 44, height: 44, alignItems: 'center', paddingTop: 4 },
  sensorHeading: { flex: 1, alignItems: 'center', paddingTop: 3, gap: 1 },
  sensorHero: { width: 157, height: 157 },
  sensorContent: { flexGrow: 1, width: '100%', maxWidth: 560, alignSelf: 'center', borderTopLeftRadius: 20, borderTopRightRadius: 20,
    marginTop: -12, paddingHorizontal: 19, paddingTop: 25, paddingBottom: 36, gap: 7 },
  riskCard: { minHeight: 149, borderRadius: 11, alignItems: 'center', paddingTop: 13 },
  riskMeter: { width: '80%', maxWidth: 255, height: 110, marginTop: 3 },
  riskMeterText: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 10 },
  riskPercent: { lineHeight: 44 },
  sensorNote: { paddingVertical: 12, paddingHorizontal: 16, lineHeight: 13 },
  sensorPair: { flexDirection: 'row', gap: 8 },
  sensorControls: { marginTop: 5, borderRadius: 10, paddingHorizontal: 11, backgroundColor: '#FFF' },
  sensorControlRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8 },
  modeRow: { minHeight: 66, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#D7E2E9' },
  modeBadge: { alignSelf: 'flex-start', marginTop: 3, minWidth: 75, textAlign: 'center', paddingHorizontal: 9,
    paddingVertical: 2, borderRadius: 12, backgroundColor: '#E8F3FF', overflow: 'hidden' },
  relayCard: { marginTop: 6 },
  sensorControlCopy: { flex: 1 },
  relayBadge: { borderRadius: 20, backgroundColor: '#EBF3F8', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4 },
  relayStopped: { backgroundColor: '#DFF3EA' },
  confirmBackdrop: { justifyContent: 'flex-end', alignItems: 'center' },
  confirmPanel: { paddingHorizontal: 36, paddingBottom: 34, alignItems: 'center', gap: 10 },
  confirmIcon: { width: 85, height: 85, borderRadius: 43, marginTop: 12, marginBottom: 8,
    backgroundColor: '#E7F3FC', alignItems: 'center', justifyContent: 'center', elevation: 3,
    shadowColor: ink, shadowOpacity: 0.16, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } },
  confirmButton: { alignSelf: 'stretch', minHeight: 40, alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#CBDCE8', borderRadius: 9 },
  cancelButton: { marginTop: 4, backgroundColor: '#E8F3FF', borderColor: '#E8F3FF' },
});
