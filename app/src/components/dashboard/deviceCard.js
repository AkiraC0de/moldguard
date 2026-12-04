import { useTheme, useThemeStyles, LinearGradient } from './theme';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Icon, Label, ink, muted } from './ui';
import ToggleSwitch from './toggleSwitch';
import { STALE_AFTER_MS } from '../../hooks/useSensorFeed';

const pod = require('../../../assets/moldguard/home-pod.png');
const podOff = require('../../../assets/moldguard/home-pod-off.png');
const compactPod = require('../../../assets/moldguard/device-card-icon.png');

// Feed connectivity is derived from the reading timestamp, never from the power switch.
// Readings come from the simulator, so the fresh state is labelled Simulated, not Live:
// the card must never claim live hardware telemetry.
export function feedStatus(device, now = Date.now()) {
  const lastReadingAt = Date.parse(device?.lastReadingAt ?? '');
  if (!Number.isFinite(lastReadingAt)) return { label: 'No data', color: '#6B7C8C' };
  if (now - lastReadingAt <= STALE_AFTER_MS) return { label: 'Simulated', color: '#459639' };
  return { label: 'Stale', color: '#995700' };
}

function Metric({ title, value, color, icon, small }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={styles.metric}>
    <View style={styles.metricCopy}>
      <Label size={8} numberOfLines={1}>{title}{small && <Text style={styles.smallTitle}> (Relative Humidity)</Text>}</Label>
      {value != null && <Label size={small ? 14 : 10} color={color} weight={700}>{value}</Label>}
    </View>
    {icon === 'connection' ? <View style={[styles.dot, { backgroundColor: color }]} /> :
      <View style={styles.metricIcon}><Icon size={14} name={icon} color={icon === 'Risk' ? color : undefined} /></View>}
  </View>;
}

export default function DeviceCard({ device, onToggle, compact, onDetails, onManage, editing, checked, showFavorite }) {
  const styles = useThemeStyles(baseStyles);
  const { dark } = useTheme();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!device.lastReadingAt) return undefined;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, [device.lastReadingAt]);
  // Readiness is a one-shot deadline. A card mounted while the pod is still
  // collecting must stop saying Waiting when the deadline passes, even if no
  // reading arrived (in which case the interval above is not running).
  useEffect(() => {
    if (!Number.isFinite(device.readingsReadyAt)) return undefined;
    const remaining = device.readingsReadyAt - Date.now();
    if (remaining <= 0) {
      const timer = setTimeout(() => setNow(Date.now()), 0);
      return () => clearTimeout(timer);
    }
    const timer = setTimeout(() => setNow(Date.now()), remaining);
    return () => clearTimeout(timer);
  }, [device.readingsReadyAt]);
  const readingsPending = device.readingsReadyAt > now;
  const feed = feedStatus(device, now);
  const connection = readingsPending ? { label: 'Waiting', color: '#6B7C8C' } : feed;
  const riskColor = { Low: '#237A2A', Medium: '#995700', High: '#B3261E' }[device.risk] ?? '#6B7C8C';
  // A cold start drops volatile readings. Show an em dash rather than the string
  // "undefined" until the next poll repopulates the card.
  const mode = device.on ? (device.mode ?? '—') : 'Off';
  const modeColor = !device.on ? muted : device.mode === 'Standby' ? '#008C7E' : device.mode ? '#245DDE' : '#6B7C8C';
  const powerLabel = `${device.name} power`;
  const cardLabel = editing ? device.name : `Open ${device.name} details${device.on ? '' : ', off'}, ${connection.label.toLowerCase()}`;
  const cardActions = {
    onPress: onDetails,
    onLongPress: () => { if (!editing) onManage(); },
    accessibilityRole: editing ? 'checkbox' : 'button',
    accessibilityLabel: showFavorite ? `${cardLabel}, favorite` : cardLabel,
    accessibilityHint: editing ? undefined : 'Press and hold for device actions',
    accessibilityState: editing ? { checked } : undefined,
    accessibilityActions: editing ? undefined : [{ name: 'manage', label: 'Device actions' }],
    onAccessibilityAction: ({ nativeEvent }) => {
      if (!editing && nativeEvent.actionName === 'manage') onManage();
    },
  };
  const selection = editing && <View pointerEvents="none" style={[styles.selection, compact && styles.compactSelection, checked && styles.selected]}>
    {checked && <Label size={12} weight={700} color="#FFF">✓</Label>}
  </View>;
  const dehumidifying = device.on && device.mode === 'Dehumidifying';
  const compactModeColor = dehumidifying ? '#B9464C' : modeColor;
  const title = <View style={[styles.titleRow, compact && styles.compactTitle]}>
    {showFavorite && <Text accessible={false} style={[styles.star, compact && styles.compactStar]}>{'\u2605'}</Text>}
    <Label size={compact ? 13 : 15} weight={compact ? 700 : 600}
      style={[styles.deviceName, compact && styles.compactName]}>{device.name}</Label>
  </View>;
  const room = <Label size={compact ? 9 : 8} color={compact ? muted : undefined}>{device.room}</Label>;
  if (compact) return <View style={styles.compact}>
    <Pressable {...cardActions} style={styles.compactContent}>
      <View style={styles.compactTop}>
        <View style={[styles.compactIcon, dark && styles.darkCompactIcon]} accessible={false}>
          {dark ? <Icon name="Pod" size={26} color="#EAF4FC" />
            : <Image source={compactPod} style={styles.compactIconImage} resizeMode="stretch" accessible={false} />}
        </View>
        <View style={styles.compactMode}>
          <Label size={8} color={compactModeColor} weight={600} style={styles.compactModeLabel}>{mode}</Label>
          <View style={[styles.modeDot, { backgroundColor: dehumidifying ? '#E56868' : device.on ? '#26A69A' : muted }]} />
        </View>
      </View>
      {title}
      {room}
      <Label size={9} style={styles.compactStatus}>{readingsPending ? 'Collecting readings' : `${device.on ? 'On' : 'Off'} · ${connection.label}`}</Label>
    </Pressable>
    {editing ? selection : <ToggleSwitch value={device.on} accessibilityLabel={powerLabel} onPress={onToggle} style={styles.compactPower} />}
  </View>;
  const cardColors = device.on ? ['#F0F8FD', '#C7DAE6', '#EDF5FA'] : ['#DCDDDD', '#D6D8DA'];
  return <LinearGradient surface colors={cardColors} style={[styles.device, !device.on && styles.deviceOff]}>
    <Pressable {...cardActions} style={StyleSheet.absoluteFill} />
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Image source={device.on ? pod : podOff} resizeMode="contain"
        style={[styles.pod, !device.on && styles.podOff]} accessible={false} />
    </View>
    <View pointerEvents="box-none" style={styles.deviceTop}>
      <View pointerEvents="none">
        {title}
        {room}
      </View>
      {editing ? <View style={styles.powerSpace} /> : <ToggleSwitch value={device.on} accessibilityLabel={powerLabel} onPress={onToggle} />}
    </View>
    <View pointerEvents="none" style={styles.deviceBottom}>
      {device.on && <Label size={10} color={muted} style={styles.mode}>Current Mode: <Label size={10} weight={700} color={modeColor}>{mode}</Label>{device.temperature != null ? ` · ${Number(device.temperature).toFixed(1)}°C` : ''}</Label>}
      <View style={styles.metrics}>
        <Metric title="RH" small value={readingsPending ? '—' : device.on ? (device.humidity != null ? `${device.humidity}%` : '—') : null} icon="Drop" />
        <Metric title="Feed" value={connection.label} color={connection.color} icon="connection" />
        <Metric title="Mold Risk" value={readingsPending ? '—' : device.on ? (device.risk ?? '—') : null} color={riskColor} icon="Risk" />
      </View>
    </View>
    {selection}
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  metric: { flex: 1, minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 1,
    backgroundColor: '#FBFCFD', borderRadius: 5, paddingHorizontal: 6, elevation: 2, shadowColor: ink,
    shadowOpacity: 0.16, shadowRadius: 2, shadowOffset: { width: 0, height: 2 } },
  metricCopy: { flexShrink: 1 },
  smallTitle: { fontSize: 5, fontFamily: 'Poppins_400Regular' },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 3 },
  metricIcon: { width: 23, height: 23, borderRadius: 12, borderColor: '#DFE9F0', borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  compact: { minHeight: 150, backgroundColor: '#FFF', borderRadius: 15,
    shadowColor: ink, shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  compactContent: { flex: 1, padding: 10, gap: 4 },
  compactTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 3 },
  compactIcon: { width: 37, height: 44, backgroundColor: '#F7F7F7B3', borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  compactIconImage: { width: 61, height: 62 },
  darkCompactIcon: { backgroundColor: '#30475D' },
  compactMode: { flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 4, paddingTop: 3 },
  compactModeLabel: { flexShrink: 1 },
  modeDot: { width: 14, height: 14, borderRadius: 7 },
  compactName: { lineHeight: 16 },
  compactStatus: { marginTop: 'auto' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  compactTitle: { marginTop: 3, alignItems: 'flex-start' },
  deviceName: { flexShrink: 1 },
  star: { color: '#FFBF00', fontSize: 21, lineHeight: 23, includeFontPadding: false },
  compactStar: { fontSize: 15, lineHeight: 16 },
  powerSpace: { height: 20 },
  selection: { position: 'absolute', top: 8, right: 8, width: 23, height: 23, borderRadius: 12, borderWidth: 1,
    borderColor: '#577C8E', backgroundColor: '#F8FBFD', alignItems: 'center', justifyContent: 'center' },
  compactSelection: { top: undefined, bottom: 8 },
  selected: { backgroundColor: '#2474AA', borderColor: '#2474AA' },
  compactPower: { position: 'absolute', bottom: 10, right: 16 },
  device: { minHeight: 179, borderRadius: 21, borderWidth: 1, borderColor: '#C2D8E6', overflow: 'hidden', justifyContent: 'space-between', padding: 9 },
  deviceOff: { borderColor: '#D2DADE' },
  pod: { width: 220, height: 165, position: 'absolute', right: -25, top: 4 },
  podOff: { width: 280, height: 176, right: -53, top: -10 },
  deviceTop: { alignItems: 'flex-start', paddingTop: 5, gap: 6, alignSelf: 'flex-start', maxWidth: '55%' },
  deviceBottom: { gap: 5 },
  mode: { marginTop: 8 },
  metrics: { flexDirection: 'row', gap: 5 },
});
