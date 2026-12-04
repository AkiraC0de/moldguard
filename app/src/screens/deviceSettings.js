import FirstPodGuide from './firstPodGuide';
import { useSurface, TextInput, useReducedMotion, useThemeStyles, LinearGradient, StatusBar } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { BackHandler, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label, ink, muted } from '../components/dashboard/ui';
import { PreviewNotice } from '../components/dashboard/dailyAnalytics';
import { sharedStyles as baseSharedStyles } from '../components/dashboard/sharedStyles';
import SwipeableSheet from '../components/dashboard/swipeableSheet';

const pod = require('../../assets/moldguard/device.png');
const timeZones = ['Asia/Hong_Kong', 'Asia/Manila', 'UTC'];
const risks = ['Safe', 'Moderate', 'High', 'Risk'];
const riskColors = [
  { track: '#398F69', text: '#287D55', badge: '#E5F4EC' },
  { track: '#E6B13E', text: '#915D00', badge: '#FFF0CE' },
  { track: '#D8842F', text: '#A75912', badge: '#FBE8D6' },
  { track: '#AC4041', text: '#A63737', badge: '#FAE4E4' },
];
const durations = ['2 hours', '4 hours', '6 hours', 'No runtime limit'];
const titles = {
  overview: 'Device Settings', info: 'Device Info', name: 'Device Info',
  location: 'Location', timezone: 'Time Zone',
  network: 'Network Connection', firmware: 'Firmware Update', support: 'Support & User Guide',
};
const sheets = {
  risk: ['Shield', 'Mold risk trigger', 'Preview when automatic protection would start'],
  buzzer: ['SoundOn', 'Alarm buzzer', 'Preview the pod’s buzzer preference'],
  automation: ['Bolt', 'Smart automation', 'Preview your automatic humidity rules'],
  timer: ['Timer', 'Cycle safety timer', 'Preview a limit on continuous appliance runtime'],
  remove: ['Risk', 'Remove Device', 'Are you sure you want to remove this device?'],
};

function Row({ label, value, onPress, control, danger = false }) {
  const styles = useThemeStyles(baseStyles);
  const contents = <>
    <Label size={13} color={danger ? '#B64B53' : ink} style={styles.rowLabel}>{label}</Label>
    {!!value && <Label size={11} color={muted} style={styles.rowValue}>{value}</Label>}
    {control}
    {onPress && !danger && <Label size={18} color={muted}>›</Label>}
  </>;
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={styles.row}>{contents}</Pressable>
    : <View style={styles.row}>{contents}</View>;
}

function Toggle({ label, value, onChange }) {
  return <Switch accessibilityLabel={label} value={value} onValueChange={onChange}
    trackColor={{ false: '#CAD7E0', true: ink }} thumbColor="#FFF" />;
}

function Options({ values, selected, onSelect, descriptions = {} }) {
  const styles = useThemeStyles(baseStyles);
  return values.map(value => <Pressable key={value} accessibilityRole="radio"
    accessibilityState={{ checked: selected === value }} onPress={() => onSelect(value)}
    style={[styles.option, selected === value && styles.optionSelected]}>
    <View style={[styles.radio, selected === value && styles.radioSelected]}>
      {selected === value && <View style={styles.radioDot} />}
    </View>
    <View style={styles.rowLabel}>
      <Label size={14} weight={700}>{value}</Label>
      {!!descriptions[value] && <Label size={11} weight={400} color="#526A82" style={styles.optionDescription}>{descriptions[value]}</Label>}
    </View>
    {selected === value && <Label color="#2366A0" size={11} weight={700} style={styles.selectedBadge}>Selected</Label>}
  </Pressable>);
}

function HumidityLimit({ label, value, onChange, description, color }) {
  const styles = useThemeStyles(baseStyles);
  const [width, setWidth] = useState(0);
  const progress = `${(value - 20) / 60 * 100}%`;
  const update = next => onChange(Math.max(20, Math.min(80, next)));
  function slide({ nativeEvent }) {
    if (width > 0) update(Math.round(20 + nativeEvent.locationX / width * 60));
  }
  return <View style={styles.limit}>
    <View style={styles.riskCardHeader}>
      <Label size={13} weight={700} style={styles.rowLabel}>{label}</Label>
      <Label size={12} weight={700} color={color} style={styles.percentBadge}>{value}%</Label>
    </View>
    <View style={styles.humiditySlider} onLayout={event => setWidth(event.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onResponderGrant={slide} onResponderMove={slide}
      onResponderTerminationRequest={() => false} accessible accessibilityRole="adjustable"
      accessibilityLabel={label} accessibilityValue={{ min: 20, max: 80, now: value, text: `${value}%` }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName === 'increment') update(value + 1);
        if (nativeEvent.actionName === 'decrement') update(value - 1);
      }}>
      <View pointerEvents="none" style={styles.humidityTrack}>
        <View style={[styles.humidityFill, { width: progress, backgroundColor: color }]} />
      </View>
      <View pointerEvents="none" style={[styles.humidityThumb, { left: progress, borderColor: color }]} />
    </View>
    <Label size={11} weight={400} color="#526A82">{description}</Label>
  </View>;
}

function SheetNote({ title, children, tinted }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={[styles.sheetNote, tinted && styles.sheetNoteTint]}>
    <Icon name="Info" size={17} color={tinted ? '#357DB4' : '#526A82'} />
    <View style={styles.rowLabel}>
      <Label size={12} weight={700}>{title}</Label>
      <Label size={11} weight={400} color="#526A82" style={styles.optionDescription}>{children}</Label>
    </View>
  </View>;
}

function RiskTrigger({ level, protection, onLevelChange, onProtectionChange }) {
  const surface = useSurface();
  const styles = useThemeStyles(baseStyles);
  const [trackWidth, setTrackWidth] = useState(0);
  const index = Math.max(0, risks.indexOf(level));
  const palette = riskColors[index];

  function selectIndex(next) {
    onLevelChange(risks[Math.min(risks.length - 1, Math.max(0, next))]);
  }

  function selectAt(event) {
    if (trackWidth > 0) selectIndex(Math.floor(event.nativeEvent.locationX / trackWidth * risks.length));
  }

  return <>
    <Label size={13} weight={400} color="#526A82" style={styles.riskIntro}>
      Preview the risk level that would trigger a connected dehumidifier or exhaust fan.
    </Label>
    <Label size={12} weight={700} color="#526A82" style={styles.riskSection}>MOLD RISK THRESHOLD</Label>
    <View style={styles.riskCard}>
      <View style={styles.riskCardHeader}>
        <Label size={14} weight={700} style={styles.rowLabel}>Start protection at</Label>
        <Label size={11} weight={700} color={palette.text} style={[styles.riskBadge, { backgroundColor: surface(palette.badge) }]}>{level}</Label>
      </View>
      <View style={styles.riskSlider} onLayout={event => setTrackWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true} onResponderGrant={selectAt} onResponderMove={selectAt}
        onResponderTerminationRequest={() => false} accessible accessibilityRole="adjustable"
        accessibilityLabel="Mold risk threshold"
        accessibilityValue={{ min: 1, max: 4, now: index + 1, text: level }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === 'increment') selectIndex(index + 1);
          if (nativeEvent.actionName === 'decrement') selectIndex(index - 1);
        }}>
        <View pointerEvents="none" style={styles.riskScale}>{riskColors.map(({ track }) =>
          <View key={track} style={[styles.riskSegment, { backgroundColor: track }]} />)}</View>
        <View pointerEvents="none" style={[styles.riskThumb, { left: `${(index + 0.5) / risks.length * 100}%` }]}>
          <View style={styles.riskThumbDot} />
        </View>
      </View>
      <View style={styles.riskLabels}>
        {risks.map((label, ordinal) => <Pressable key={label} accessibilityRole="radio"
          accessibilityState={{ checked: index === ordinal }} onPress={() => selectIndex(ordinal)}
          style={styles.riskLabel}>
          <Label color={riskColors[ordinal].text} size={11} weight={index === ordinal ? 700 : 400}>{label}</Label>
        </Pressable>)}
      </View>
      <View style={styles.riskDescription}>
        <Label size={12} weight={400} color="#526A82">In this preview, protection would start at {level} risk or above.</Label>
        <Label size={11} weight={400} color="#526A82">Drag the control to adjust the threshold.</Label>
      </View>
    </View>
    <Label size={12} weight={700} color="#526A82" style={styles.riskSection}>ADDITIONAL PROTECTION</Label>
    <View style={[styles.riskCard, styles.protectionCard]}>
      <View style={styles.riskCardHeader}>
        <Label size={14} weight={700} style={styles.rowLabel}>Moisture risk protection</Label>
        <Toggle label="Moisture risk protection" value={protection} onChange={onProtectionChange} />
      </View>
      <Label size={12} weight={400} color="#526A82" style={styles.riskBody}>
        Preview: would also activate when conditions approach condensation, even below your risk threshold.
      </Label>
    </View>
    <Label size={11} weight={400} color="#526A82" style={styles.riskFootnote}>Preview only — no connected relay appliances are switched.</Label>
  </>;
}

function SettingsSheet({ type, draft, setDraft, onClose, onSave, onRemove }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  const reduceMotion = useReducedMotion();
  const [icon, title, subtitle] = sheets[type];
  const invalid = type === 'automation' && draft.turnOn <= draft.turnOff;
  const isRisk = type === 'risk';
  const isEditor = type !== 'remove';
  const headingIcon = type === 'buzzer' && !draft.buzzer ? 'SoundOff' : icon;
  function update(key, value) { setDraft(current => ({ ...current, [key]: value })); }
  return <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <View style={[sharedStyles.alertBackdrop, styles.backdrop]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close settings panel" onPress={onClose} />
      <SwipeableSheet style={styles.sheet} onDismiss={onClose}>
        <ScrollView bounces={false} contentContainerStyle={[styles.sheetContent, isEditor && styles.riskSheet]}>
          <View style={styles.sheetHeading}>
            <View style={[styles.iconTile, isEditor && styles.riskIcon]}><Icon name={headingIcon} size={isEditor ? 28 : 21} color={isEditor ? '#357DB4' : ink} /></View>
            <View style={styles.rowLabel}><Label size={isEditor ? 20 : 17} weight={700} accessibilityRole="header">{title}</Label>
              <Label color={muted} size={isEditor ? 12 : 11} weight={400}>{subtitle}</Label></View>
          </View>
          {type === 'timer' && <>
            <Label size={13} weight={400} color="#526A82" style={styles.riskIntro}>Preview how long connected appliances could run before the relay pauses power for a cooldown.</Label>
            <Label size={12} weight={700} color="#526A82" style={styles.riskSection}>MAXIMUM CONTINUOUS RUNTIME</Label>
            <Options values={durations} selected={draft.duration} onSelect={value => update('duration', value)}
              descriptions={{ '4 hours': 'Recommended for everyday use', 'No runtime limit': 'Disables the cycle safety timer' }} />
            <SheetNote title="Preview cooldown">After the limit, power would stay off for 30 minutes before the appliance could resume.</SheetNote>
          </>}
          {type === 'buzzer' && <>
            <Label size={13} weight={400} color="#526A82" style={styles.riskIntro}>Preview the pod’s buzzer preference. No audible hardware alarm is triggered.</Label>
            <Label size={12} weight={700} color="#526A82" style={styles.riskSection}>BUZZER PREFERENCE</Label>
            <Options values={['On', 'Off']} selected={draft.buzzer ? 'On' : 'Off'} onSelect={value => update('buzzer', value === 'On')}
              descriptions={{ On: 'Remember an audible-warning preference in this preview.', Off: 'Keep the preview buzzer silent.' }} />
            <SheetNote title="Sound preference only">This preview setting does not control a hardware buzzer, notification delivery, or automatic rules.</SheetNote>
          </>}
          {isRisk && <RiskTrigger level={draft.risk} protection={draft.protection}
            onLevelChange={value => update('risk', value)} onProtectionChange={value => update('protection', value)} />}
          {type === 'automation' && <>
            <View style={[styles.riskCard, styles.protectionCard]}>
              <View style={styles.riskCardHeader}>
                <Icon name="Drop" size={23} color="#357DB4" />
                <Label size={14} weight={700} style={styles.rowLabel}>Auto dehumidification preview</Label>
                <Toggle label="Auto dehumidification preview" value={draft.automatic} onChange={value => update('automatic', value)} />
              </View>
              <Label size={11} weight={400} color="#526A82">Preview rule: would control the relay using your humidity limits.</Label>
            </View>
            <Label size={12} weight={700} color="#526A82" style={styles.riskSection}>HUMIDITY LIMITS</Label>
            <View style={[styles.riskCard, styles.protectionCard]}>
              <HumidityLimit label="Turn on above" value={draft.turnOn} onChange={value => update('turnOn', value)}
                color="#357DB4" description="Preview: would start dehumidification when humidity rises." />
              <View style={styles.limitDivider} />
              <HumidityLimit label="Turn off below" value={draft.turnOff} onChange={value => update('turnOff', value)}
                color="#5D7E99" description="Preview: would stop dehumidification when humidity drops." />
              <Label size={11} weight={400} color={invalid ? '#B64B53' : '#526A82'} accessibilityLiveRegion="polite">
                Keep the off limit lower than the on limit.
              </Label>
            </View>
            <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={invalid ? 'alert' : undefined}>
              {invalid && <Label size={12} color="#B64B53">Turn off humidity must be lower than turn on humidity.</Label>}
            </View>
            <View style={[styles.riskCard, styles.protectionCard]}>
              <View style={styles.riskCardHeader}>
                <Label size={14} weight={700} style={styles.rowLabel}>Water tank protection preview</Label>
                <Toggle label="Water tank protection preview" value={draft.tankProtection} onChange={value => update('tankProtection', value)} />
              </View>
              <Label size={11} weight={400} color="#526A82">Preview: would turn the relay off when the tank is full to help prevent overflow.</Label>
            </View>
            <SheetNote title="Your preview automation" tinted>{draft.automatic
              ? `On above ${draft.turnOn}% · Off below ${draft.turnOff}% · Tank protection ${draft.tankProtection ? 'on' : 'off'}`
              : `Auto dehumidification off · Tank protection ${draft.tankProtection ? 'on' : 'off'}`}</SheetNote>
          </>}
          {type === 'remove' ? <View style={styles.removeActions}>
            <Pressable style={[styles.button, styles.secondary]} accessibilityRole="button" onPress={onRemove}><Label>Yes, I’m sure</Label></Pressable>
            <Pressable style={styles.button} accessibilityRole="button" onPress={onClose}><Label color="#FFF">No, Cancel</Label></Pressable>
          </View> : <Pressable style={[styles.button, styles.riskSave, invalid && styles.disabled]} accessibilityRole="button"
            accessibilityState={{ disabled: invalid }} disabled={invalid} onPress={onSave}>
            <Label color="#FFF" size={14} weight={700}>{({ timer: 'Save timer', buzzer: 'Save preference', risk: 'Save trigger', automation: 'Save rules' })[type]}</Label>
          </Pressable>}
        </ScrollView>
      </SwipeableSheet>
    </View>
  </Modal>;
}

export default function DeviceSettings({ device, onChange, onRemove, onClose }) {
  const styles = useThemeStyles(baseStyles);
  const [page, setPage] = useState('overview');
  const [guideOpen, setGuideOpen] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [draft, setDraft] = useState(null);
  const [text, setText] = useState('');
  const settings = { risk: 'Moderate', duration: '4 hours', protection: true, automatic: true,
    turnOn: 60, turnOff: 50, tankProtection: true, led: true, timezone: 'Asia/Hong_Kong', ...device.settings };
  const buzzer = device.alerts?.buzzer ?? true;

  function back() {
    if (page === 'overview') onClose();
    else if (['name', 'location', 'timezone'].includes(page)) setPage('info');
    else setPage('overview');
  }
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [page, onClose]);

  function openSheet(type) {
    setDraft({ ...settings, buzzer });
    setSheet(type);
  }

  function saveSheet() {
    if (sheet === 'buzzer') onChange(current => ({ alerts: { buzzer: true, tank: true, ...current.alerts, buzzer: draft.buzzer } }));
    else onChange(() => ({ settings: {
      ...settings, risk: draft.risk, protection: draft.protection, duration: draft.duration,
      automatic: draft.automatic, turnOn: draft.turnOn, turnOff: draft.turnOff, tankProtection: draft.tankProtection,
    } }));
    setSheet(null);
  }

  const editing = page === 'name';
  function saveText() {
    const value = text.trim();
    if (!value) return;
    onChange(() => ({ name: value }));
    setPage('info');
  }

  return <LinearGradient colors={['#C8DAE7', '#F5F8FA', '#FFF']} locations={[0, 0.55, 1]} style={baseSharedStyles.screen}>
    <StatusBar barStyle="dark-content" />
    <SafeAreaView style={baseSharedStyles.screen}>
      <KeyboardAvoidingView style={baseSharedStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.toolbar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} style={styles.toolbarAction} onPress={back}>
            <Icon name="Back" size={19} color="#65899E" />
          </Pressable>
          <Label size={15} weight={700} accessibilityRole="header">{titles[page]}</Label>
          <View style={styles.toolbarAction}>
            {editing && <Pressable accessibilityRole="button" accessibilityState={{ disabled: !text.trim() }} disabled={!text.trim()}
              style={styles.toolbarSave} onPress={saveText}>
              <Label color={text.trim() ? '#247EAA' : muted}>Save</Label>
            </Pressable>}
          </View>
        </View>
        <ScrollView key={page} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <PreviewNotice>Preview settings — saved on this phone only. No commands are sent to a physical pod.</PreviewNotice>
          {page === 'overview' && <>
            <Pressable accessibilityRole="button" accessibilityLabel="Device Info" onPress={() => setPage('info')} style={styles.deviceCard}>
              <Image source={pod} resizeMode="contain" style={styles.pod} accessible={false} />
              <View style={styles.rowLabel}>
                <Label size={13} weight={700}>{device.name}</Label>
                <Label size={11} color={muted}>{device.room}</Label>
                <Label size={11} color="#237469" style={styles.status}>{device.on ? device.mode : 'Off'}</Label>
              </View>
              <Label size={18} color={muted}>›</Label>
            </Pressable>
            <View style={styles.tiles}>
              <View style={styles.tile}><Row label="Mold Risk Trigger" value={settings.risk} onPress={() => openSheet('risk')} /></View>
              <View style={styles.tile}><Row label="Alarm Buzzer" value={buzzer ? 'On' : 'Off'} onPress={() => openSheet('buzzer')} /></View>
            </View>
            <View style={styles.group}>
              <Row label="Smart Automation Rules (preview)" onPress={() => openSheet('automation')} />
              <Row label="Cycle Safety Timer (preview)" value={settings.duration} onPress={() => openSheet('timer')} />
            </View>
            <View style={styles.group}>
              <Row label="Status LED Indicator" control={<Toggle label="Status LED Indicator" value={settings.led}
                onChange={led => onChange(() => ({ settings: { ...settings, led } }))} />} />
              <Row label="Network Connection" value="Demo Wi-Fi" onPress={() => setPage('network')} />
            </View>
            <View style={styles.group}>
              <Row label="Firmware Update" value="Demo" onPress={() => setPage('firmware')} />
              <Row label="Support & User Guide" onPress={() => setPage('support')} />
            </View>
            <View style={styles.group}><Row label="Remove Device" danger onPress={() => openSheet('remove')} /></View>
          </>}
          {page === 'info' && <>
            <View style={styles.whiteGroup}>
              <Row label="Device Name" value={device.name} onPress={() => { setText(device.name); setPage('name'); }} />
              <Row label="Location" value={device.room} onPress={() => setPage('location')} />
              <Row label="Time Zone" value={settings.timezone} onPress={() => setPage('timezone')} />
            </View>
            <View style={styles.whiteGroup}>
              <Row label="WiFi Network" value="Demo Wi-Fi" />
              <Row label="Signal Strength (sample)" value={`${device.signal} of 3 bars`} />
            </View>
          </>}
          {editing && <>
            {page === 'name' && <View style={styles.nameHeading}>
              <Label size={19} weight={700}>Name Your Device</Label>
              <Label size={11} color={muted}>You can always change this later.</Label>
            </View>}
            <View style={styles.inputRow}>
              <TextInput autoFocus value={text} onChangeText={setText} maxLength={40}
                accessibilityLabel="Device name"
                returnKeyType="done" onSubmitEditing={saveText} style={styles.input} />
              <Pressable accessibilityRole="button" accessibilityLabel="Clear text" style={styles.clearButton} onPress={() => setText('')}><Label size={20}>×</Label></Pressable>
            </View>
          </>}
          {page === 'location' && <View style={styles.whiteGroup}>
            <Row label="Bedroom" control={<Icon name="CheckCircle" size={16} color={muted} />} />
          </View>}
          {page === 'timezone' && <View style={styles.whiteGroup}>{timeZones.map(timezone =>
            <Row key={timezone} label={timezone} value={settings.timezone === timezone ? '✓' : undefined}
              onPress={() => onChange(() => ({ settings: { ...settings, timezone } }))} />)}</View>}
          {page === 'network' && <View style={styles.whiteGroup}>
            <Row label="WiFi Network" value="Demo Wi-Fi" /><Row label="Signal Strength (sample)" value={`${device.signal} of 3 bars`} />
          </View>}
          {page === 'firmware' && <View style={styles.whiteGroup}><Row label="Firmware status" value="Demo mode" /></View>}
          {page === 'support' && <>
            <View style={styles.whiteGroup}><Row label="Welcome to MoldGuard" onPress={() => setGuideOpen(true)} /></View>
            <View style={styles.help}>
            <Label weight={700}>Pod controls</Label>
            <Label size={11}>Use Smart Automation Rules to preview humidity limits, and Alarm Buzzer to set the pod’s buzzer preference in this preview.</Label>
            </View>
          </>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    {guideOpen && <FirstPodGuide onClose={() => setGuideOpen(false)} />}
    {sheet && <SettingsSheet type={sheet} draft={draft} setDraft={setDraft} onClose={() => setSheet(null)} onSave={saveSheet} onRemove={onRemove} />}
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  toolbar: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 },
  toolbarAction: { width: 50, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  toolbarSave: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { alignSelf: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 17, paddingBottom: 24, gap: 12 },
  deviceCard: { flexDirection: 'row', alignItems: 'center', gap: 9, padding: 9, backgroundColor: '#FFF', borderRadius: 15 },
  pod: { width: 54, height: 54 },
  status: { alignSelf: 'flex-start', backgroundColor: '#C6E9E3', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 7, marginTop: 3 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 11, paddingVertical: 5,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#C8D7E14D' },
  rowLabel: { flex: 1 },
  rowValue: { flexShrink: 1, textAlign: 'right' },
  group: { borderRadius: 13, overflow: 'hidden', backgroundColor: '#DFE8EF' },
  whiteGroup: { borderRadius: 13, overflow: 'hidden', backgroundColor: '#FFF' },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { flex: 1, borderRadius: 13, overflow: 'hidden', backgroundColor: '#DFE8EF', justifyContent: 'center' },
  nameHeading: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  inputRow: { borderRadius: 12, backgroundColor: '#FFF', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  input: { flex: 1, minWidth: 0, minHeight: 48, color: ink, fontFamily: 'Poppins_500Medium', fontSize: 16 },
  clearButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  help: { backgroundColor: '#FFF', borderRadius: 12, padding: 14, gap: 6 },
  backdrop: { justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '92%' },
  sheetContent: { padding: 17, paddingTop: 4, gap: 9 },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 5 },
  iconTile: { width: 39, height: 39, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E4F1FA' },
  option: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 53, borderRadius: 13, paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: '#DAE4EE' },
  optionSelected: { borderColor: '#357DB4', backgroundColor: '#EBF4FC' },
  radio: { width: 19, height: 19, borderRadius: 10, borderWidth: 1.5, borderColor: '#ADBDCD', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: '#357DB4' },
  radioDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#357DB4' },
  optionDescription: { marginTop: 3, lineHeight: 16 },
  selectedBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 15, overflow: 'hidden', backgroundColor: '#D9EAF9' },
  button: { flexGrow: 1, borderRadius: 10, minHeight: 48, backgroundColor: ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  disabled: { opacity: 0.5 },
  secondary: { backgroundColor: '#EBF1F6' },
  removeActions: { flexDirection: 'row', gap: 8 },
  limit: { gap: 3 },
  limitDivider: { height: 1, backgroundColor: '#E3EBF2', marginVertical: 3 },
  percentBadge: { minWidth: 61, textAlign: 'center', paddingVertical: 4, borderRadius: 16, overflow: 'hidden', backgroundColor: '#EAF3FB' },
  humiditySlider: { height: 44, justifyContent: 'center', marginHorizontal: 8 },
  humidityTrack: { height: 5, borderRadius: 3, backgroundColor: '#D7E4EC', overflow: 'hidden' },
  humidityFill: { height: '100%' },
  humidityThumb: { width: 19, height: 19, position: 'absolute', top: 12, transform: [{ translateX: -9.5 }],
    borderRadius: 10, borderWidth: 2, backgroundColor: '#FFF' },
  sheetNote: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 12, borderRadius: 13, backgroundColor: '#F2F6F9' },
  sheetNoteTint: { backgroundColor: '#E6F2FC' },
  riskSheet: { paddingHorizontal: 20, paddingTop: 11, paddingBottom: 22, gap: 10 },
  riskIcon: { width: 42, height: 42, borderRadius: 13 },
  riskIntro: { marginTop: 3, lineHeight: 19 },
  riskSection: { marginTop: 8 },
  riskCard: { borderWidth: 1, borderColor: '#DAE4EE', borderRadius: 16, backgroundColor: '#F5F8FA', padding: 15, gap: 8 },
  riskCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  riskBadge: { paddingHorizontal: 17, paddingVertical: 5, borderRadius: 20, overflow: 'hidden' },
  riskSlider: { height: 44, justifyContent: 'center' },
  riskScale: { flexDirection: 'row', borderRadius: 5, overflow: 'hidden' },
  riskSegment: { flex: 1, height: 10 },
  riskThumb: { position: 'absolute', top: 10, width: 24, height: 24, transform: [{ translateX: -12 }],
    borderWidth: 2, borderColor: ink, borderRadius: 12, backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center' },
  riskThumbDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: ink },
  riskLabels: { flexDirection: 'row', marginTop: -6 },
  riskLabel: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  riskDescription: { borderTopWidth: 1, borderTopColor: '#DDE6EE', paddingTop: 9, gap: 4 },
  protectionCard: { backgroundColor: '#FFF' },
  riskBody: { lineHeight: 18 },
  riskFootnote: { marginTop: 3 },
  riskSave: { minHeight: 48, borderRadius: 14, marginTop: 9 },
  errorSlot: { minHeight: 18, justifyContent: 'center', marginTop: -3 },
});
