import ToggleSwitch from '../components/dashboard/toggleSwitch';
import { TextInput, useThemeStyles } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SwipeableSheet from '../components/dashboard/swipeableSheet';
import { sharedStyles as baseSharedStyles } from '../components/dashboard/sharedStyles';
import { Icon, Label, ink } from '../components/dashboard/ui';

const preferencesKey = 'moldguard.notification-preferences';
const secondary = '#657D96';
const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const allDays = days.map((_, index) => index);
const defaults = {
  push: true, mold: true, tank: true, disconnected: true, activity: false, normal: true, sound: true,
  quiet: { enabled: false, start: '22:00', end: '07:00', days: allDays },
};
const groups = [
  ['Alerts that need attention', [
    ['mold', 'High mold risk', 'When humidity stays above your limit'],
    ['tank', 'Water tank alerts', 'Almost full, full, or removed'],
    ['disconnected', 'Pod disconnected', 'When a pod loses its connection'],
  ]],
  ['Device updates', [
    ['activity', 'Automatic device activity', 'When dehumidification starts or stops'],
    ['normal', 'Back to normal', 'When humidity returns to your target'],
  ]],
  ['Sounds & schedule', [['sound', 'Notification sound', 'Play a sound for incoming alerts']]],
];

export function useNotificationPreferences(email) {
  const storageKey = email && email !== 'demo@example.com' ? preferencesKey + '.' + email : preferencesKey;
  const [preferences, setPreferences] = useState(defaults);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKey).then(value => {
      if (!active || !value) return;
      const saved = JSON.parse(value);
      if (saved && typeof saved === 'object') setPreferences({ ...defaults, ...saved, quiet: { ...defaults.quiet, ...saved.quiet } });
    }).catch(() => {}).finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (loaded) AsyncStorage.setItem(storageKey, JSON.stringify(preferences)).catch(() => {});
  }, [loaded, preferences]);
  return [preferences, setPreferences];
}

function Preference({ title, description, value, onChange }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={styles.preference}>
    <View style={styles.grow}>
      <Label size={13} weight={700}>{title}</Label>
      <Label size={10} weight={400} color={secondary} style={styles.description}>{description}</Label>
    </View>
    <ToggleSwitch accessibilityLabel={title} value={value} onPress={() => onChange(!value)} />
  </View>;
}

function timeMinutes(time) {
  if (!/^\d{1,2}:\d{2}$/.test(time)) return null;
  const [hours, minutes] = time.split(':').map(Number);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
}

function timeLabel(time) {
  const minutes = timeMinutes(time);
  if (minutes === null) return time;
  const hours = Math.floor(minutes / 60);
  return `${hours % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hours < 12 ? 'AM' : 'PM'}`;
}

function TimeField({ label, time, onChange }) {
  const styles = useThemeStyles(baseStyles);
  const [editing, setEditing] = useState(false);
  return <View style={styles.preference}>
    <Label size={13} weight={700} style={styles.grow}>{label}</Label>
    <TextInput value={editing ? time : timeLabel(time)} onChangeText={onChange} onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)} selectTextOnFocus autoCorrect={false}
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
      accessibilityLabel={`${label}, enter 24-hour time as HH:MM`} placeholder="HH:MM" maxLength={editing ? 5 : undefined}
      style={styles.timeInput} />
  </View>;
}

export function QuietHours({ schedule, onSave, onClose }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  const [draft, setDraft] = useState(schedule);
  const [error, setError] = useState('');
  const start = timeMinutes(draft.start);
  const end = timeMinutes(draft.end);
  function change(key, value) {
    setDraft(current => ({ ...current, [key]: value }));
    setError('');
  }
  function save() {
    if (start === null || end === null || start === end) {
      setError('Enter two different times in HH:MM format.');
      return;
    }
    if (draft.enabled && draft.days.length === 0) { setError('Select at least one repeat day.'); return; }
    onSave(draft);
  }
  const repeat = draft.days.length === 7 ? 'Every day' : draft.days.map(index => days[index].slice(0, 3)).join(', ') || 'No repeat days';
  return <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <KeyboardAvoidingView style={[sharedStyles.alertBackdrop, styles.backdrop]}
      behavior={Platform.select({ ios: 'padding', android: 'height' })}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close quiet hours" onPress={onClose} />
      <SwipeableSheet style={styles.sheet} onDismiss={onClose}>
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={styles.sheetContent}>
          <View style={styles.heading}>
            <View style={styles.moon}><Icon name="Moon" size={24} color="#367DB4" /></View>
            <View style={styles.grow}>
              <Label size={18} weight={700} accessibilityRole="header">Quiet hours</Label>
              <Label size={10} color={secondary}>Set a schedule for silent notifications</Label>
            </View>
          </View>
          <Label size={11} weight={400} color={secondary}>Keep notification sounds quiet during your chosen hours. Alerts still appear in the app.</Label>
          <View style={[styles.card, styles.quietToggle]}>
            <Preference title="Enable quiet hours" description="Use the schedule below" value={draft.enabled}
              onChange={enabled => change('enabled', enabled)} />
          </View>
          <Label size={10} color={secondary} weight={700}>SCHEDULE</Label>
          <View style={styles.card}>
            <TimeField label="Start time" time={draft.start} onChange={value => change('start', value)} />
            <View style={styles.divider} />
            <TimeField label="End time" time={draft.end} onChange={value => change('end', value)} />
          </View>
          <Label size={9} color={secondary}>{start !== null && end !== null && end < start ? 'Ends the next morning · ' : ''}Uses your phone’s local time</Label>
          <Label size={10} color={secondary} weight={700}>REPEAT</Label>
          <View style={styles.days}>
            {days.map((day, index) => {
              const selected = draft.days.includes(index);
              return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={day} accessibilityState={{ checked: selected }}
                style={[styles.day, selected && styles.daySelected]} onPress={() => {
                  change('days', selected ? draft.days.filter(item => item !== index) : [...draft.days, index].sort((a, b) => a - b));
                }}>
                <Label size={11} weight={700} color={selected ? '#FFF' : ink}>{day[0]}</Label>
              </Pressable>;
            })}
          </View>
          <View style={styles.scheduleSummary}>
            <Label size={11} weight={700}>{repeat} · {timeLabel(draft.start)}–{timeLabel(draft.end)}</Label>
            <Label size={9} color={secondary}>Device automation and the pod buzzer stay unchanged.</Label>
          </View>
          {!!error && <Label size={10} color="#B64B53" accessibilityLiveRegion="polite">{error}</Label>}
          <Pressable accessibilityRole="button" style={styles.save} onPress={save}><Label size={13} weight={700} color="#FFF">Save schedule</Label></Pressable>
        </ScrollView>
      </SwipeableSheet>
    </KeyboardAvoidingView>
  </Modal>;
}

export default function NotificationSettings({ preferences, onChange }) {
  const styles = useThemeStyles(baseStyles);
  const [quietOpen, setQuietOpen] = useState(false);
  function update(key, value) { onChange(current => ({ ...current, [key]: value })); }
  return <>
    <Label size={11} color={secondary} style={styles.intro}>Choose what you hear from MoldGuard.</Label>
    <View style={[styles.card, styles.lift, styles.push]}>
      <Preference title="Push notifications" description="Receive alerts on this phone" value={preferences.push}
        onChange={value => update('push', value)} />
    </View>
    {groups.map(([heading, entries]) => <View key={heading} style={styles.section}>
      <Label size={14} weight={700} accessibilityRole="header">{heading}</Label>
      <View style={[styles.card, styles.lift]}>
        {entries.map(([key, title, description], index) => <View key={key}>
          {index > 0 && <View style={styles.divider} />}
          <Preference title={title} description={description} value={preferences[key]} onChange={value => update(key, value)} />
        </View>)}
        {heading === 'Sounds & schedule' && <>
          <View style={styles.divider} />
          <Pressable style={styles.preference} accessibilityRole="button" onPress={() => setQuietOpen(true)}>
            <View style={styles.grow}>
              <Label size={13} weight={700}>Quiet hours</Label>
              <Label size={10} color={secondary} style={styles.description}>Set a schedule for silent notifications</Label>
            </View>
            <Label size={11} color={secondary}>{preferences.quiet.enabled ? 'On' : 'Off'}</Label>
            <Label size={18} color={secondary}>›</Label>
          </Pressable>
        </>}
      </View>
    </View>)}
    <Label size={10} color={secondary} style={styles.footer}>Changes are saved automatically.</Label>
    {quietOpen && <QuietHours schedule={preferences.quiet} onClose={() => setQuietOpen(false)}
      onSave={quiet => { update('quiet', quiet); setQuietOpen(false); }} />}
  </>;
}

const baseStyles = StyleSheet.create({
  grow: { flex: 1 },
  intro: { marginBottom: 4 },
  section: { gap: 8 },
  card: { borderRadius: 14, borderWidth: 1, borderColor: '#DFE8F0', backgroundColor: '#FFF', paddingHorizontal: 13 },
  push: { backgroundColor: '#E5F2FC' },
  lift: { shadowColor: ink, shadowOpacity: 0.24, shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  preference: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  description: { marginTop: 3 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: '#DCE6EF' },
  footer: { textAlign: 'center', marginTop: 4 },
  backdrop: { justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { maxHeight: '94%' },
  sheetContent: { paddingHorizontal: 19, paddingBottom: 16, paddingTop: 4, gap: 13 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  moon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#E5F2FC', alignItems: 'center', justifyContent: 'center' },
  quietToggle: { backgroundColor: '#F5F8FA' },
  timeInput: { width: 106, minHeight: 30, paddingVertical: 3, textAlign: 'center', color: '#23669D',
    fontFamily: 'Poppins_700Bold', fontSize: 13, borderRadius: 9, backgroundColor: '#E5F2FC' },
  days: { flexDirection: 'row', gap: 6 },
  day: { flex: 1, minHeight: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF3F8' },
  daySelected: { backgroundColor: ink },
  scheduleSummary: { borderRadius: 13, padding: 12, gap: 4, backgroundColor: '#F1F5F8' },
  save: { minHeight: 46, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: ink },
});
