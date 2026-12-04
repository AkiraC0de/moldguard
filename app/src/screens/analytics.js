import { AnalyticsPeriod, EnergyOverview, PodReport } from '../components/dashboard/dailyAnalytics';
import { useTheme, useSurface, TextInput, useThemeStyles, LinearGradient, StatusBar } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { BackHandler, Image, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SwipeableSheet from '../components/dashboard/swipeableSheet';
import { Icon, Label, ink } from '../components/dashboard/ui';
import { sharedStyles as baseSharedStyles } from '../components/dashboard/sharedStyles';
import { STALE_AFTER_MS } from '../hooks/useSensorFeed';

const podImage = require('../../assets/moldguard/device.png');
const slate = '#61778F';
const zones = [
  { label: 'Safe', track: '#307807', text: '#287500', tint: '#ECF8ED' },
  { label: 'Moderate', track: '#FCC641', text: '#8E5800', tint: '#FFF3CB' },
  { label: 'High', track: '#F07901', text: '#A15108', tint: '#FCE9D5' },
  { label: 'Risk', track: '#A41D1D', text: '#A41D1D', tint: '#F9E4E4' },
];
function readingTimestamp(value) {
  return typeof value === 'number' ? value : Date.parse(value ?? '');
}

function readingAgeLabel(lastReadingAt, now) {
  const at = readingTimestamp(lastReadingAt);
  if (!Number.isFinite(at)) return null;
  const seconds = Math.max(0, Math.round((now - at) / 1000));
  if (seconds < 5) return 'Just now';
  if (seconds < 60) return seconds + ' s ago';
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return minutes + ' min ago';
  const hours = Math.round(minutes / 60);
  if (hours < 24) return hours + ' h ago';
  return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

// Device state comes from the reading timestamp; there are no fixture reports.
function deviceReport(device, now = Date.now()) {
  const readyAt = Number.isFinite(device?.readingsReadyAt) ? device.readingsReadyAt : 0;
  if (readyAt > now) return { status: 'Waiting', online: false, lastActive: 'First reading pending', hasReading: false };
  const at = readingTimestamp(device?.lastReadingAt);
  if (!Number.isFinite(at)) return { status: 'No readings', online: false, lastActive: 'No readings yet', hasReading: false };
  const lastActive = readingAgeLabel(at, now);
  return now - at <= STALE_AFTER_MS
    ? { status: 'Simulated', online: true, lastActive, hasReading: true }
    : { status: 'Stale', online: false, lastActive, hasReading: true };
}

const safetyTips = [
  ['Check your indoor readings', 'Use your pod’s humidity and risk readings to decide when extra drying is needed.'],
  ['Limit damp outdoor air', 'Keep rain out. Close windows when outdoor air is wetter than indoor air.'],
  ['Help your dehumidifier work', 'Empty the tank and keep its vents clear. Check that automatic control is enabled.'],
  ['Dry moisture at its source', 'Wipe condensation and check for leaks. Use exhaust fans while cooking or bathing.'],
];

function RainIcon() {
  const styles = useThemeStyles(baseStyles);
  return <View style={styles.rainIcon}><Icon name="Rain" size={24} /></View>;
}

function SafetyTipsSheet({ onClose, onCheckDevices }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  return <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={[sharedStyles.alertBackdrop, styles.backdrop]}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityLabel="Close safety tips" accessibilityRole="button" onPress={onClose} />
      <SwipeableSheet style={styles.sheet} onDismiss={onClose}>
        <ScrollView bounces={false} contentContainerStyle={styles.sheetContent}>
          <View style={styles.sheetHeading}>
            <RainIcon />
            <View style={styles.flex}>
              <Label size={19} weight={700} accessibilityRole="header">Rainy-day safety tips</Label>
              <Label size={11} color={slate}>Keep moisture under control at home</Label>
            </View>
          </View>
          <View style={styles.humidityNote}>
            <Label size={14} weight={700}>No live outdoor humidity reading</Label>
            <Label size={11} color={slate} style={styles.humidityDescription}>This rainy-day advisory is sample guidance, not live weather data.</Label>
            <Label size={10} color={slate}>Outdoor humidity alone does not confirm indoor mold.</Label>
          </View>
          <Label size={16} weight={700} accessibilityRole="header">What you can do today</Label>
          <View>
            {safetyTips.map(([title, description], index) =>
              <View key={title} style={styles.tip}>
                <View style={styles.tipNumber}><Label size={12} weight={700} color="#367CB1">{index + 1}</Label></View>
                <View style={[styles.tipCopy, index < safetyTips.length - 1 && styles.tipDivider]}>
                  <Label size={13} weight={700}>{title}</Label>
                  <Label size={11} weight={400} color={slate} style={styles.tipDescription}>{description}</Label>
                </View>
              </View>)}
          </View>
          <Pressable style={styles.checkButton} accessibilityRole="button" onPress={() => { onClose(); onCheckDevices(); }}>
            <Label size={14} weight={700} color="#FFF">Check my devices</Label>
          </Pressable>
          <Pressable style={styles.gotIt} accessibilityRole="button" onPress={onClose}><Label color={slate}>Got it</Label></Pressable>
        </ScrollView>
      </SwipeableSheet>
    </View>
  </Modal>;
}

function AnalyticsDeviceCard({ device, report, onPress }) {
  const styles = useThemeStyles(baseStyles);
  const status = report.status ?? (report.online ? 'Online' : 'Offline');
  const activity = report.hasReading === false ? report.lastActive : 'Last active: ' + report.lastActive;
  return <Pressable style={[styles.deviceCard, styles.shadow]} accessibilityRole="button"
    accessibilityLabel={['View analytics for ' + device.name, device.room, status, activity].join(', ')}
    onPress={onPress}>
    <Image source={podImage} style={styles.pod} resizeMode="contain" accessible={false} />
    <View style={styles.flex}>
      <Label size={15} weight={700}>{device.name}</Label>
      <View style={styles.statusLine}>
        <Label size={12} weight={400}>{device.room}</Label>
        <View style={[styles.statusDot, report.online ? styles.onlineDot : styles.offlineDot]} />
        <Label size={12} weight={400} color={report.online ? '#087F77' : '#696F76'}>{status}</Label>
      </View>
      <Label size={12} weight={400} style={styles.lastActive}>{activity}</Label>
    </View>
    <View style={styles.cardArrow}><Icon name="ChevronRight" size={18} color="#547B90" /></View>
  </Pressable>;
}

export default function Analytics({ devices, onSelect, onAdd, onCheckDevices, onNotifications, controls }) {
  const styles = useThemeStyles(baseStyles);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [tipsOpen, setTipsOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const query = search.trim().toLowerCase();
  const available = devices;
  const visible = available.filter(device => `${device.name} ${device.room}`.toLowerCase().includes(query));
  return <View style={styles.overview}>
    <View style={styles.overviewHeader}>
      <Label size={18} weight={700} accessibilityRole="header" style={styles.flex}>Analytics and History</Label>
      <Pressable accessibilityRole="button" hitSlop={8} accessibilityLabel={searchOpen ? 'Close search' : 'Search devices'}
        style={styles.headerAction} onPress={() => { setSearchOpen(!searchOpen); setSearch(''); }}>
        <Icon name="Search" size={17} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Add a device" hitSlop={8} style={styles.headerAction} onPress={onAdd}>
        <Icon name="Plus" size={22} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Notifications" hitSlop={8} style={styles.headerAction} onPress={onNotifications}>
        <Icon name="Bell" size={23} />
      </Pressable>
    </View>
    {searchOpen && <TextInput autoFocus value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false}
      accessibilityLabel="Search by device or room" placeholder="Search by device or room" style={styles.search} />}
    <AnalyticsPeriod {...controls} />
    <EnergyOverview devices={devices} {...controls} />
    {!controls.dailyOnly && <View style={[styles.banner, styles.shadow]}>
      <RainIcon />
      <View style={styles.flex}>
        <Label size={12} weight={700}>Sample rainy-season advisory</Label>
        <Label size={10} weight={400}>Live outdoor humidity is not available in this demo. Keep windows closed on wet days to prevent indoor spore accumulation.</Label>
        <Pressable accessibilityRole="button" style={styles.tipsButton} onPress={() => setTipsOpen(true)}>
          <Label size={9}>Learn Safety Tips</Label>
        </Pressable>
      </View>
    </View>}
    <Label size={12} style={styles.deviceCount}>Devices ({visible.length})</Label>
    <View style={styles.deviceList}>
      {visible.map(device => <AnalyticsDeviceCard key={device.id} device={device} report={deviceReport(device, now)}
        onPress={() => onSelect(device.id)} />)}
      {visible.length === 0 && <Label size={12} color={slate}>{query ? 'No matching devices.' : 'No devices available.'}</Label>}
    </View>
    {tipsOpen && <SafetyTipsSheet onClose={() => setTipsOpen(false)} onCheckDevices={onCheckDevices} />}
  </View>;
}

function MoldGrade({ report }) {
  const { dark } = useTheme();
  const surface = useSurface();
  const styles = useThemeStyles(baseStyles);
  const zone = zones[report.zone];
  return <View style={[styles.gradeCard, styles.reportShadow]}>
          <View style={styles.gradeHeading}>
            <Label size={15}>Mold Risk Grade</Label>
            <View style={[styles.zoneBadge, { backgroundColor: surface(zone.tint) }]}>
              <View style={[styles.riskDot, { backgroundColor: zone.track }]} />
              <Label size={9} color={zone.text}>{zone.label} Zone</Label>
            </View>
          </View>
          <View style={styles.gradeScale}>
            {zones.map((item, index) => <View key={item.label} style={styles.zone}>
              <Label size={11} weight={400} color={index === report.zone ? item.text : slate}>{item.label}</Label>
              <View style={[styles.zoneTrack, { backgroundColor: item.track }]} />
              {index === report.zone && <View style={[styles.zoneMarker, dark && { borderBottomColor: '#FFFFFF' }]} />}
            </View>)}
          </View>
          <Label size={10} weight={400} style={styles.gradeSummary}>{report.summary}</Label>
        </View>;
}

export function AnalyticsReport({ device, onClose, controls }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => subscription.remove();
  }, [onClose]);
  return <LinearGradient colors={['#C3D6E3', '#FFFFFF']} locations={[0, 0.67]} style={sharedStyles.screen}>
    <StatusBar barStyle="dark-content" />
    <SafeAreaView style={sharedStyles.screen}>
      <ScrollView contentContainerStyle={styles.reportContent}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to Analytics and History" onPress={onClose} style={styles.reportBack}>
          <Icon name="Back" size={20} />
        </Pressable>
        <View style={styles.reportHeading}>
          <Label size={22} weight={700} accessibilityRole="header" style={sharedStyles.centerText}>{device.name}</Label>
          <Label size={14} weight={400}>{device.room}</Label>
        </View>
        <AnalyticsPeriod {...controls} />
        <PodReport device={device} {...controls} renderGrade={report => <MoldGrade report={report} />} />
      </ScrollView>
    </SafeAreaView>
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  flex: { flex: 1 },
  overview: { paddingHorizontal: 5 },
  overviewHeader: { flexDirection: 'row', alignItems: 'center', minHeight: 56, paddingHorizontal: 9 },
  headerAction: { width: 30, height: 44, justifyContent: 'center', alignItems: 'center' },
  search: { minHeight: 40, marginBottom: 10, borderRadius: 10, paddingHorizontal: 10, backgroundColor: '#FFF', color: ink },
  banner: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, padding: 10, paddingVertical: 15, borderRadius: 11, backgroundColor: '#F2F7FA' },
  rainIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5F1FA' },
  tipsButton: { alignSelf: 'flex-start', borderRadius: 5, backgroundColor: '#C3D8E6', paddingHorizontal: 13, paddingVertical: 4, marginTop: 10 },
  deviceCount: { marginLeft: 5, marginTop: 17, marginBottom: 7 },
  deviceList: { gap: 13 },
  deviceCard: { minHeight: 88, borderRadius: 18, backgroundColor: '#FFF', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 12, gap: 12 },
  pod: { width: 58, height: 64 },
  statusLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginVertical: 2 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  onlineDot: { backgroundColor: '#26A69A' },
  offlineDot: { backgroundColor: '#C5CAD0' },
  lastActive: { marginTop: 3 },
  cardArrow: { alignSelf: 'flex-end', marginBottom: 5 },
  riskDot: { width: 9, height: 9, borderRadius: 5 },
  shadow: { shadowColor: '#587386', shadowOpacity: 0.16, shadowRadius: 4, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  reportContent: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 18, paddingBottom: 26, gap: 13 },
  reportBack: { width: 37, height: 43, justifyContent: 'center', alignItems: 'center' },
  reportHeading: { alignItems: 'center', marginTop: 2, marginBottom: 16 },
  gradeCard: { borderRadius: 21, padding: 16, backgroundColor: '#ECF3F7' },
  gradeHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 5 },
  zoneBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 9, borderRadius: 14 },
  gradeScale: { flexDirection: 'row', gap: 2, marginTop: 15, marginBottom: 3 },
  zone: { flex: 1, alignItems: 'center', minHeight: 47, position: 'relative' },
  zoneTrack: { width: '100%', height: 20, borderRadius: 5 },
  zoneMarker: { width: 0, height: 0, alignSelf: 'center', borderBottomWidth: 10, borderBottomColor: '#20252B',
    borderLeftWidth: 7, borderRightWidth: 7, borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  gradeSummary: { lineHeight: 15, marginTop: 9 },
  reportShadow: { borderWidth: StyleSheet.hairlineWidth, borderColor: '#FFF', shadowColor: '#242B30', shadowOpacity: 0.23,
    shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  backdrop: { justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '94%' },
  sheetContent: { paddingHorizontal: 20, paddingTop: 6, paddingBottom: 14, gap: 15 },
  sheetHeading: { flexDirection: 'row', gap: 11, alignItems: 'center' },
  humidityNote: { backgroundColor: '#E6F2FC', borderRadius: 14, padding: 12 },
  humidityDescription: { marginTop: 4 },
  tip: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  tipNumber: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5F1FA', marginTop: 2 },
  tipCopy: { flex: 1, paddingTop: 3, paddingBottom: 11, marginBottom: 4 },
  tipDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#C9D6E2' },
  tipDescription: { marginTop: 4, lineHeight: 16 },
  checkButton: { minHeight: 46, borderRadius: 13, justifyContent: 'center', alignItems: 'center', backgroundColor: ink },
  gotIt: { minHeight: 34, justifyContent: 'center', alignItems: 'center' },
});
