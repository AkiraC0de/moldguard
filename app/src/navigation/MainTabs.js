import ProfileAvatar from '../components/dashboard/profileAvatar';
import AsyncStorage from '@react-native-async-storage/async-storage';
import FirstPodGuide, { FirstPodTour } from '../screens/firstPodGuide';
import { localDay, sampleWeek, sampleMonth } from '../components/dashboard/dailyAnalytics';
import { useThemeStyles, LinearGradient, StatusBar, ThemeProvider } from '../components/dashboard/theme';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label } from '../components/dashboard/ui';
import { sharedStyles } from '../components/dashboard/sharedStyles';
import Home from '../screens/home';
import Devices from '../screens/devices';
import Analytics, { AnalyticsReport } from '../screens/analytics';
import Me from '../screens/me';
import Pairing from '../screens/pairing';
import DeviceDetails from '../screens/deviceDetails';
import SensorDetails from '../screens/sensorDetails';
import Notifications from '../screens/notifications';
import { useNotificationPreferences } from '../screens/notificationSettings';
import BottomNavBar from './BottomNavBar';
import { DeviceEditToolbar } from '../components/dashboard/deviceList';
import { useSensorFeed } from '../hooks/useSensorFeed';
import { feedHealthPatch, mergeDemoDevices, serializeAccountState, toDevicePatch, toPersistedDevice } from '../lib/sensors';

export default function MainTabs({ account, onSignOut }) {
  const storageKey = 'moldguard.account.' + account.email;
  const [saved, setSaved] = useState(undefined);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey)
      .then(value => { if (active) setSaved(value ? JSON.parse(value) : null); })
      .catch(() => { if (active) setSaved(null); });
    return () => { active = false; };
  }, [storageKey]);
  if (saved === undefined) return <View style={sharedStyles.screen} />;
  return <ThemeProvider><MainTabsContent account={account} saved={saved} storageKey={storageKey} onSignOut={onSignOut} /></ThemeProvider>;
}

function MainTabsContent({ account, saved, storageKey, onSignOut }) {
  const styles = useThemeStyles(baseStyles);
  const [tab, setTab] = useState('Home');
  const [period, onPeriod] = useState('24 Hours');
  const today = localDay();
  const [day, onDay] = useState(today);
  const [week, onWeek] = useState(sampleWeek);
  const [month, onMonth] = useState(sampleMonth);
  const [filter, setFilter] = useState('Favorites');
  const [devices, setDevices] = useState(() =>
    (Array.isArray(saved?.devices) ? saved.devices.map(toPersistedDevice) : []));

  // Feed health is transient. The card's Simulated/Stale label still comes from
  // lastReadingAt, so a transient failure never hides fresh data or the power state.
  const onFeedHealth = useCallback((id, entry) => {
    const patch = feedHealthPatch(entry);
    if (!patch) return;
    setDevices(current => {
      const index = current.findIndex(device => device.id === id);
      if (index === -1) return current;
      const device = current[index];
      if (device.feedOffline === patch.feedOffline
        && device.feedFailures === patch.feedFailures
        && device.feedError === patch.feedError) return current;
      const next = current.slice();
      next[index] = { ...device, ...patch };
      return next;
    });
  }, []);

  useSensorFeed(devices, (id, reading) => {
    const patch = toDevicePatch(reading);
    if (!patch) return;
    setDevices(current => current.map(device => (
      device.id === id ? { ...device, ...patch, readingsReadyAt: undefined } : device
    )));
  }, 6000, onFeedHealth);
  const analyticsControls = { period, onPeriod, day, onDay, week, onWeek, month, onMonth, dailyOnly: true, today,
    hasNewPods: devices.some(device => device.readingsReadyAt) };
  // Readiness is a deadline, not a permanent flag: clear it once it has passed so
  // cards and details stop waiting even when the pod never sends a reading.
  useEffect(() => {
    const now = Date.now();
    const overdue = devices.some(device => Number.isFinite(device.readingsReadyAt) && device.readingsReadyAt <= now);
    if (overdue) {
      const timer = setTimeout(() => {
        setDevices(current => current.map(device => (
          Number.isFinite(device.readingsReadyAt) && device.readingsReadyAt <= now
            ? { ...device, readingsReadyAt: undefined }
            : device
        )));
      }, 0);
      return () => clearTimeout(timer);
    }
    const next = Math.min(...devices
      .map(device => device.readingsReadyAt)
      .filter(time => Number.isFinite(time) && time > now));
    if (!Number.isFinite(next)) return undefined;
    const timer = setTimeout(() => {
      const endedAt = Date.now();
      setDevices(current => current.map(device => (
        Number.isFinite(device.readingsReadyAt) && device.readingsReadyAt <= endedAt
          ? { ...device, readingsReadyAt: undefined }
          : device
      )));
    }, Math.max(0, next - now));
    return () => clearTimeout(timer);
  }, [devices]);
  const [editIds, setEditIds] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [updatesRead, setUpdatesRead] = useState(false);
  const [pairingOpen, setPairingOpen] = useState(false);
  const [connectionRequest, setConnectionRequest] = useState(false);
  const [profile, setProfile] = useState(() => saved?.profile ?? { name: account.name, email: account.email, mode: 'online' });
  const [tourSeen, setTourSeen] = useState(saved?.tourSeen ?? false);
  const [guideStarted, setGuideStarted] = useState(saved?.guideStarted ?? false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [firstPodId, setFirstPodId] = useState(saved?.firstPodId ?? devices.find(device => device.pairedDay)?.id);
  const [tourAnchor, setTourAnchor] = useState(null);
  const dashboardRef = useRef(null);
  const addButtonRef = useRef(null);
  const showTour = tab === 'Home' && !tourSeen && devices.length === 0;

  function measureAddButton() {
    if (!showTour || !dashboardRef.current || !addButtonRef.current) return;
    addButtonRef.current.measureLayout(dashboardRef.current, (x, y, width, height) => {
      setTourAnchor({ x: x + width / 2, y: y + height / 2 });
    }, () => {});
  }

  function openDevice(id) {
    const device = devices.find(item => item.id === id);
    if (tab === 'Analytics' && device?.readingsReadyAt) {
      onPeriod('24 Hours');
      onDay(localDay(new Date(Math.min(Date.now(), device.readingsReadyAt))));
    }
    setSelectedId(id);
    if (!guideStarted && id === firstPodId) {
      setGuideStarted(true);
      setGuideOpen(true);
    }
  }
  const [notificationPreferences, setNotificationPreferences] = useNotificationPreferences(account.email);
  const accountState = useMemo(
    () => serializeAccountState({ devices, profile, tourSeen, guideStarted, firstPodId }),
    [devices, profile, tourSeen, guideStarted, firstPodId],
  );
  useEffect(() => {
    AsyncStorage.setItem(storageKey, accountState).catch(() => {});
  }, [storageKey, accountState]);
  const bluetoothMode = profile.mode === 'bluetooth';
  const activeDevices = bluetoothMode ? devices.filter(device => device.id === profile.pairedPod).slice(0, 1) : devices;
  const selected = activeDevices.find(device => device.id === selectedId);
  const visible = bluetoothMode ? activeDevices : devices.filter(device => filter === 'All Devices' ||
    (filter === 'Favorites' ? device.favorite : device.room === filter));

  const editing = editIds !== null;
  const selection = visible.filter(device => editIds?.includes(device.id));
  const allFavorites = selection.length > 0 && selection.every(device => device.favorite);
  const finishEditing = () => setEditIds(null);

  useEffect(() => {
    if (!editing) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setEditIds(null);
      return true;
    });
    return () => subscription.remove();
  }, [editing]);

  function toggleSelection(id) {
    setEditIds(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]);
  }

  function applySelection(remove) {
    if (!selection.length) return;
    const ids = new Set(selection.map(device => device.id));
    setDevices(current => remove
      ? current.filter(device => !ids.has(device.id))
      : current.map(device => ids.has(device.id) ? { ...device, favorite: !allFavorites } : device));
    setEditIds([]);
  }

  function selectTab(next) {
    setTab(next);
    if (showTour) setTourSeen(true);
    if (next === 'Home' || next === 'Devices') setFilter('Favorites');
  }

  useEffect(() => {
    const deadlines = devices.map(device => device.highPowerUntil).filter(Number.isFinite);
    if (!deadlines.length) return;
    const timer = setTimeout(() => {
      const now = Date.now();
      setDevices(current => current.map(device =>
        device.highPowerUntil && device.highPowerUntil <= now
          ? { ...device, dehumidifierMode: device.previousMode ?? 'Balanced', highPowerUntil: null, previousMode: null }
          : device));
    }, Math.max(0, Math.min(...deadlines) - Date.now()));
    return () => clearTimeout(timer);
  }, [devices]);

  function togglePower(id) {
    updateDevice(id, device => {
      if (!device.on || !device.highPowerUntil) return { on: !device.on };
      return { on: false, dehumidifierMode: device.previousMode ?? 'Balanced', highPowerUntil: null, previousMode: null };
    });
  }

  function updateDevice(id, update) {
    setDevices(current => current.map(item => item.id === id ? { ...item, ...update(item) } : item));
  }

  function removeDevice(id) {
    setDevices(current => current.filter(device => device.id !== id));
    setSelectedId(current => current === id ? null : current);
  }

  function updateSelectedAlerts(key, value) {
    if (selectedId === null) return;
    updateDevice(selectedId, item => ({
      alerts: { buzzer: true, tank: true, ...item.alerts, [key]: value },
    }));
  }

  function openPairing() {
    if (bluetoothMode && activeDevices.length) {
      setConnectionRequest(true);
      selectTab('Me');
      return;
    }
    setPairingOpen(true);
  }

  function loadDemoData() {
    const now = new Date();
    const stamp = { pairedDay: localDay(now), pairedHour: now.getHours(), readingsReadyAt: now.getTime() };
    const demoDevices = [
      { id: 'demo-pod-living', name: 'Living Room Pod', room: 'Living Room', ...stamp, humidity: 58, water: 41, riskPercent: 22, risk: 'Low', signal: 3, mode: 'Standby', on: true, favorite: true },
      { id: 'demo-pod-bedroom', name: 'Bedroom Pod', room: 'Bedroom', ...stamp, humidity: 72, water: 18, riskPercent: 68, risk: 'High', signal: 2, mode: 'Dehumidifying', on: true, favorite: true },
    ];
    // Demo data is additive: a paired pod is never replaced, and loading twice
    // cannot create duplicate ids.
    setDevices(current => mergeDemoDevices(current, demoDevices));
    setTourSeen(true);
    setFilter('Favorites');
  }
  if (pairingOpen) return <Pairing onClose={() => setPairingOpen(false)} onComplete={({ name }) => {
    const pairedAt = new Date();
    const readingsReadyAt = pairedAt.getTime() + 10 * 60 * 1000;
    const id = 'demo-pod-' + pairedAt.getTime();
    setDevices(current => [...current, {
      id, name, room: 'Bedroom', pairedDay: localDay(pairedAt), pairedHour: pairedAt.getHours(), readingsReadyAt, humidity: 52, water: 0,
      riskPercent: 15, risk: 'Low', signal: 3, mode: 'Standby', on: true, favorite: false,
    }]);
    if (bluetoothMode) setProfile(current => ({ ...current, pairedPod: id }));
    setTourSeen(true);
    if (!firstPodId) setFirstPodId(id);
    setPairingOpen(false);
    setTab('Devices');
    setFilter('All Devices');
  }} />;

  if (guideOpen) return <FirstPodGuide onClose={() => setGuideOpen(false)} />;
  if (selected && !notificationsOpen && tab === 'Analytics') return <AnalyticsReport controls={analyticsControls} device={selected} onClose={() => setSelectedId(null)} />;
  if (selected && (tab === 'Devices' || notificationsOpen)) return <SensorDetails device={selected}
    key={selected.id} backLabel={notificationsOpen ? 'Back to Notifications' : 'Back to My Devices'}
    onClose={() => setSelectedId(null)} onToggle={() => togglePower(selectedId)}
    onDeviceChange={change => updateDevice(selectedId, change)}
    onRemove={() => removeDevice(selectedId)} />;
  if (selected) return <DeviceDetails key={selectedId} device={selected} onClose={() => setSelectedId(null)}
    onToggle={() => togglePower(selectedId)}
    onAlertChange={updateSelectedAlerts} />;
  if (notificationsOpen) return <Notifications devices={activeDevices} onViewDevice={openDevice}
    onClose={() => setNotificationsOpen(false)} preferences={notificationPreferences}
    onPreferencesChange={setNotificationPreferences} updatesRead={updatesRead} onMarkRead={() => setUpdatesRead(true)} />;
  const avatar = profile.photoUri ? { uri: profile.photoUri } : undefined;
  if (tab === 'Me') return <Me profile={profile} onProfileChange={setProfile} avatar={avatar} devices={devices}
    preferences={notificationPreferences} onPreferencesChange={setNotificationPreferences}
    onSignOut={onSignOut} connectionRequest={connectionRequest} onConnectionRequestHandled={() => setConnectionRequest(false)}
    footer={<BottomNavBar activeTab={tab} onSelect={selectTab} />} />;

  const deviceListProps = {
    visible,
    bluetoothMode,
    filter: bluetoothMode ? 'All Devices' : filter,
    setFilter: next => {
      if (editing && next !== filter) setEditIds([]);
      setFilter(next);
    },
    editIds,
    onManage: id => setEditIds([id]),
    onSelect: editing ? toggleSelection : openDevice,
    onToggle: togglePower,
    onLoadDemo: loadDemoData,
  };
  const openNotifications = () => setNotificationsOpen(true);
  const background = tab === 'Analytics' ? ['#C3D6E3', '#FFFFFF'] :
    tab === 'Devices' ? ['#FFFFFF', '#C7D9E5'] : ['#FCFDFE', '#E7EFF4', '#C3D6E3'];
  return <LinearGradient colors={background} locations={tab === 'Analytics' ? [0, 0.67] : undefined} style={sharedStyles.screen}>
    <StatusBar barStyle="dark-content" />
    <View ref={dashboardRef} collapsable={false} style={sharedStyles.screen} onLayout={measureAddButton}>
      <SafeAreaView style={sharedStyles.screen} edges={['top', 'left', 'right']}>
      {editing && <View style={styles.editHeader}>
        <Pressable style={styles.editButton} accessibilityRole="button" accessibilityLabel="Exit device editing" onPress={finishEditing}>
          <Label size={24}>×</Label>
        </Pressable>
        <Label size={15} weight={700} accessibilityLiveRegion="polite" style={styles.editTitle}>
          {selection.length} {selection.length === 1 ? 'Device' : 'Devices'} Selected
        </Label>
        <Pressable style={styles.editButton} accessibilityRole="button" onPress={finishEditing}>
          <Label size={13} weight={700}>Done</Label>
        </Pressable>
      </View>}
      <ScrollView key={tab} scrollEnabled={!showTour || !tourAnchor} style={sharedStyles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {!editing && tab !== 'Devices' && tab !== 'Analytics' && <View style={styles.header}>
            <ProfileAvatar name={profile.name} source={avatar} size={30} style={styles.avatar} />
            <Label size={15} weight={700} style={styles.greeting}>Hi, {profile.name}!</Label>
          <Pressable ref={addButtonRef} onLayout={measureAddButton} style={styles.action} hitSlop={8} accessibilityRole="button" accessibilityLabel="Add a device"
            onPress={openPairing}><Icon name="Plus" size={20} /></Pressable>
          <Pressable style={styles.action} hitSlop={8} accessibilityRole="button" accessibilityLabel="Notifications"
            onPress={openNotifications}><Icon name="Bell" size={19} /></Pressable>
        </View>}

        {tab === 'Home' && <Home {...deviceListProps} onAdd={openPairing} />}
        {tab === 'Devices' && <Devices {...deviceListProps} onAdd={openPairing} onNotifications={openNotifications} />}
        {tab === 'Analytics' && <Analytics controls={analyticsControls} devices={activeDevices} onSelect={openDevice} onAdd={openPairing} onNotifications={openNotifications}
          onCheckDevices={() => { selectTab('Devices'); setFilter('All Devices'); }} />}
      </ScrollView>

      {editing ? <DeviceEditToolbar key={JSON.stringify(editIds)} count={selection.length} allFavorites={allFavorites}
        onFavorite={() => applySelection(false)} onDelete={() => applySelection(true)} />
        : <BottomNavBar activeTab={tab} onSelect={selectTab} />}
    </SafeAreaView>
    {showTour && tourAnchor && <FirstPodTour anchor={tourAnchor} onAdd={openPairing} onSkip={() => setTourSeen(true)} />}
    </View>
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  editHeader: { width: '100%', maxWidth: 560, alignSelf: 'center', minHeight: 49, flexDirection: 'row',
    alignItems: 'center', paddingHorizontal: 14 },
  editButton: { width: 49, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  editTitle: { flex: 1, textAlign: 'center' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 12, paddingBottom: 25 },
  header: { minHeight: 48, marginHorizontal: 7, flexDirection: 'row', alignItems: 'center', gap: 4 },
  avatar: { width: 30, height: 30, borderRadius: 15, marginLeft: 6, borderWidth: 1, borderColor: '#CADCE6' },
  greeting: { flex: 1 },
  action: { width: 31, height: 40, alignItems: 'center', justifyContent: 'center' },
});
