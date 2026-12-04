import { useThemeStyles, LinearGradient, StatusBar } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import NotificationSettings from './notificationSettings';
import { Icon, Label, ink } from '../components/dashboard/ui';
import { sharedStyles } from '../components/dashboard/sharedStyles';
import { STALE_AFTER_MS } from '../hooks/useSensorFeed';
import { readingAttention } from '../lib/sensors';

const secondary = '#657D96';
const filters = ['All', 'Needs attention', 'Updates'];

// Alert times come from the reading that triggered them, never from render time.
export function readingTimeLabel(lastReadingAt, now = Date.now()) {
  const at = typeof lastReadingAt === 'number' ? lastReadingAt : Date.parse(lastReadingAt ?? '');
  if (!Number.isFinite(at)) return 'Time unknown';
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 5) return 'Now';
  if (seconds < 60) return `${seconds} s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function buildEntries(devices, preferences, now) {
  const out = [];
  for (const device of devices) {
    const time = readingTimeLabel(device.lastReadingAt, now);
    const missingReadings = readingAttention(device, now, STALE_AFTER_MS);
    if (missingReadings) {
      const waiting = missingReadings.reason === 'waiting';
      const lastKnown = missingReadings.reason === 'stale' || missingReadings.reason === 'offline';
      out.push({
        id: `feed-${device.id}`, deviceId: device.id, section: 'Needs attention',
        icon: waiting ? 'Timer' : 'Signal', color: '#6B7C8C',
        title: waiting ? 'Waiting for first readings' : missingReadings.reason === 'missing' ? 'No readings yet' : 'No recent readings',
        time: waiting ? 'Waiting' : lastKnown ? time : 'No data',
        description: waiting
          ? 'This pod is still collecting its first readings. Values appear automatically after pairing.'
          : lastKnown
            ? `The last reading was ${time.toLowerCase()}. Values may be out of date.`
            : 'This pod has not sent any sensor readings yet.',
      });
    }
    if (device.tankFull && preferences?.tank !== false) {
      out.push({ id: `tank-${device.id}`, deviceId: device.id, section: 'Needs attention', icon: 'DropOutline', color: '#C7790A',
        title: 'Water tank full', time,
        description: `Tank is ${device.water ?? 100}% full. Empty it to keep dehumidifying.` });
    }
    if (device.faultCode != null) {
      out.push({ id: `fault-${device.id}`, deviceId: device.id, section: 'Needs attention', icon: 'Risk', color: '#B3261E',
        title: `Device fault ${device.faultCode}`, time,
        description: 'The pod reported a fault code. Check the device before continuing.' });
    }
    if (device.risk === 'High' && !missingReadings && preferences?.mold !== false) {
      out.push({ id: `mold-${device.id}`, deviceId: device.id, section: 'Needs attention', icon: 'Risk', color: '#B3261E',
        title: 'Mold risk is high', time,
        description: `Risk index ${device.riskPercent ?? '—'} in ${device.room}. Dehumidification is recommended.` });
    }
    if (device.risk === 'Medium' && !device.tankFull && device.faultCode == null && preferences?.mold !== false) {
      out.push({ id: `mold-mid-${device.id}`, deviceId: device.id, section: 'Today', icon: 'Risk', color: '#995700',
        title: 'Mold risk is moderate', time,
        description: `Risk index ${device.riskPercent ?? '—'} in ${device.room}. Keep an eye on humidity.` });
    }
    if (!missingReadings && device.on && device.tankFull !== true && device.faultCode == null && device.risk === 'Low') {
      const temperature = device.temperature != null ? `${Number(device.temperature).toFixed(1)}°C · ` : '';
      const humidity = device.humidity != null ? `${device.humidity}% RH` : 'Humidity unavailable';
      out.push({ id: `ok-${device.id}`, deviceId: device.id, section: 'Today', icon: 'CheckCircle', color: '#2D9360',
        title: 'Readings within range', time,
        description: `${temperature}${humidity}, mold risk ${device.risk}.` });
    }
  }
  return out;
}

function NotificationCard({ entry, device, onViewDevice }) {
  const styles = useThemeStyles(baseStyles);
  const attention = entry.section === 'Needs attention';
  return <View style={[styles.event, attention ? styles.attentionCard : styles.lift]}>
    <Icon name={entry.icon} size={attention ? 25 : 23} color={entry.color} />
    <View style={styles.grow}>
      <View style={styles.eventHeading}>
        <Label size={13} weight={700} style={styles.grow}>{entry.title}</Label>
        <Label size={9} color={secondary}>{entry.time}</Label>
      </View>
      <Label size={10} weight={400} color={secondary} style={styles.meta}>{device.name} · {device.room}</Label>
      <Label size={11} weight={400} color={secondary} style={styles.eventCopy}>{entry.description}</Label>
      {!!entry.badge && <Label size={9} color="#246EAE" style={styles.running}>{entry.badge}</Label>}
      {attention && <Pressable style={styles.viewButton} accessibilityRole="button" onPress={() => onViewDevice(device.id)}>
        <Label size={11} weight={700} color="#FFF">View device</Label>
      </Pressable>}
    </View>
  </View>;
}

export default function Notifications({ devices, onViewDevice, onClose, preferences, onPreferencesChange, updatesRead, onMarkRead }) {
  const styles = useThemeStyles(baseStyles);
  const [filter, setFilter] = useState('All');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  function back() {
    if (settingsOpen) setSettingsOpen(false);
    else onClose();
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [settingsOpen, onClose]);

  const deviceMap = new Map(devices.map(device => [device.id, device]));
  const entries = buildEntries(devices, preferences, now);
  const latestReadingAt = devices.reduce((latest, device) => {
    const at = Date.parse(device.lastReadingAt ?? '');
    return Number.isFinite(at) && at > latest ? at : latest;
  }, 0);
  const updatedLabel = latestReadingAt ? `Updated ${readingTimeLabel(latestReadingAt, now)}` : 'Waiting for readings';
  const available = entries.filter(entry => deviceMap.has(entry.deviceId));
  const attentionCount = new Set(available.filter(entry => entry.section === 'Needs attention').map(entry => entry.deviceId)).size;
  const sections = filter === 'Needs attention' ? ['Needs attention'] :
    filter === 'Updates' ? ['Today', 'Yesterday'] : ['Needs attention', 'Today', 'Yesterday'];
  return <LinearGradient colors={['#C4D7E4', '#FFFFFF']} locations={[0, 0.69]} style={sharedStyles.screen}>
    <StatusBar barStyle="dark-content" />
    <SafeAreaView style={sharedStyles.screen}>
      <View style={styles.toolbar}>
        <Pressable style={styles.action} accessibilityRole="button" accessibilityLabel={settingsOpen ? 'Back to Notifications' : 'Back to current tab'} onPress={back}>
          <Icon name="Back" size={20} />
        </Pressable>
        <Label size={18} weight={700} accessibilityRole="header" style={styles.heading}>{settingsOpen ? 'Notification settings' : 'Notifications'}</Label>
        <View style={styles.action}>
          {!settingsOpen && <Pressable accessibilityRole="button" accessibilityLabel="Notification settings"
            onPress={() => setSettingsOpen(true)} style={styles.action}>
            <Icon name="Settings" size={21} />
          </Pressable>}
        </View>
      </View>
      <ScrollView key={settingsOpen ? 'settings' : 'inbox'} contentContainerStyle={styles.content}>
        {settingsOpen ? <NotificationSettings preferences={preferences} onChange={onPreferencesChange} /> : <>
          <View style={styles.filters}>
            {filters.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: item === filter }}
              onPress={() => setFilter(item)} style={[styles.filter, item === 'Needs attention' && styles.wideFilter, item === filter && styles.activeFilter]}>
              <Label size={11} weight={item === filter ? 700 : 500} color={item === filter ? '#FFF' : ink}>{item}</Label>
            </Pressable>)}
          </View>
          <View style={[styles.overview, styles.lift]}>
            <Icon name="ShieldOutline" size={32} color="#4087C1" />
            <View style={styles.grow}>
              <Label size={11} weight={400} color={secondary}>Your home at a glance</Label>
              <Label size={15} weight={700}>{attentionCount === 0 ? 'Your devices are up to date' :
                attentionCount === 1 ? '1 device needs attention' : `${attentionCount} devices need attention`}</Label>
              <Label size={10} weight={400} color={secondary} style={styles.meta}>{devices.length} {devices.length === 1 ? 'pod' : 'pods'} paired · {updatedLabel}</Label>
            </View>
          </View>
          {sections.map(section => {
            const list = available.filter(entry => entry.section === section);
            if (!list.length) return null;
            return <View key={section} style={styles.section}>
              <View style={styles.sectionHeading}>
                <Label size={15} weight={700} accessibilityRole="header">{section}</Label>
                {section === 'Needs attention' && <Label size={10} weight={700} color="#8B5912" style={styles.sectionCount}>{list.length}</Label>}
                {section === 'Today' && <Pressable style={styles.markRead} accessibilityRole="button"
                  accessibilityState={{ disabled: updatesRead }} disabled={updatesRead} onPress={onMarkRead}>
                  <Label size={10} color={secondary}>{updatesRead ? 'All updates read' : 'Mark all as read'}</Label>
                </Pressable>}
              </View>
              {list.map(entry => <NotificationCard key={entry.id} entry={entry}
                device={deviceMap.get(entry.deviceId)} onViewDevice={onViewDevice} />)}
            </View>;
          })}
          {(filter === 'Needs attention' || available.length === 0) &&
            <Label size={11} weight={400} color={secondary} style={styles.empty}>
              {attentionCount ? 'No other alerts.' : 'You’re all caught up.'}
            </Label>}
        </>}
      </ScrollView>
    </SafeAreaView>
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  grow: { flex: 1 },
  toolbar: { alignSelf: 'center', width: '100%', maxWidth: 560, minHeight: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9 },
  heading: { flex: 1, textAlign: 'center' },
  action: { width: 36, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  content: { alignSelf: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 17, paddingTop: 7, paddingBottom: 22, gap: 12 },
  filters: { flexDirection: 'row', gap: 7 },
  filter: { flex: 1, minHeight: 35, borderRadius: 18, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  wideFilter: { flex: 1.55 },
  activeFilter: { backgroundColor: ink },
  overview: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 82, borderRadius: 15, padding: 12, backgroundColor: '#E5F2FC' },
  lift: { shadowColor: '#243A4C', shadowOpacity: 0.26, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  section: { gap: 8, marginTop: 3 },
  sectionHeading: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sectionCount: { backgroundColor: '#FFE5AD', borderRadius: 10, minWidth: 19, paddingVertical: 2, textAlign: 'center', overflow: 'hidden' },
  markRead: { marginLeft: 'auto', paddingVertical: 5, paddingHorizontal: 2 },
  event: { flexDirection: 'row', gap: 11, borderRadius: 15, padding: 12, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#E1EBF3' },
  eventHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 5 },
  attentionCard: { backgroundColor: '#FFF8E8', borderColor: '#E9AE43' },
  meta: { marginTop: 3 },
  eventCopy: { marginTop: 6, lineHeight: 16 },
  running: { alignSelf: 'flex-start', marginTop: 4, borderRadius: 5, overflow: 'hidden', backgroundColor: '#E6F2FC', paddingHorizontal: 8, paddingVertical: 2 },
  viewButton: { alignSelf: 'flex-start', marginTop: 6, paddingHorizontal: 13, minHeight: 28, borderRadius: 8, backgroundColor: ink, justifyContent: 'center' },
  empty: { textAlign: 'center', marginTop: 11 },
});
