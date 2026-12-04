import ToggleSwitch from '../components/dashboard/toggleSwitch';
import { TextInput, useReducedMotion, useThemeStyles } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import SwipeableSheet from '../components/dashboard/swipeableSheet';
import { sharedStyles as baseSharedStyles } from '../components/dashboard/sharedStyles';
import { Icon, Label, ink } from '../components/dashboard/ui';
import { PreviewNotice } from '../components/dashboard/dailyAnalytics';

const preferencesKey = 'moldguard.notification-preferences';
const secondary = '#526A82';
const danger = '#B64B53';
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
    ['activity', 'Device activity (preview)', 'When simulated dehumidification starts or stops'],
    ['normal', 'Back to normal (preview)', 'When simulated humidity returns to your target'],
  ]],
  ['Sounds & schedule', [['sound', 'Notification sound (preview)', 'Saved preference; no sound is played in this preview']]],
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
      <Label size={11} weight={400} color={secondary} style={styles.description}>{description}</Label>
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

function TimeField({ label, time, onChange, invalid }) {
  const styles = useThemeStyles(baseStyles);
  const [editing, setEditing] = useState(false);
  return <View style={styles.preference}>
    <Label size={13} weight={700} style={styles.grow}>{label}</Label>
    <TextInput value={editing ? time : timeLabel(time)} onChangeText={onChange} onFocus={() => setEditing(true)}
      onBlur={() => setEditing(false)} selectTextOnFocus autoCorrect={false}
      keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'default'}
      accessibilityLabel={`${label}, enter 24-hour time as HH:MM`} aria-invalid={invalid || undefined}
      placeholder="HH:MM" maxLength={editing ? 5 : undefined}
      style={[styles.timeInput, invalid && styles.timeInputInvalid]} />
  </View>;
}

export function QuietHours({ schedule, onSave, onClose }) {
  const styles = useThemeStyles(baseStyles);
  const sharedStyles = useThemeStyles(baseSharedStyles);
  const reduceMotion = useReducedMotion();
  const [draft, setDraft] = useState(schedule);
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState(null);
  const start = timeMinutes(draft.start);
  const end = timeMinutes(draft.end);
  function change(key, value) {
    setDraft(current => ({ ...current, [key]: value }));
    setError('');
    setErrorField(null);
  }
  function save() {
    if (start === null || end === null || start === end) {
      setError('Enter two different times in HH:MM format.');
      setErrorField('time');
      return;
    }
    if (draft.enabled && draft.days.length === 0) { setError('Select at least one repeat day.'); setErrorField('days'); return; }
    onSave(draft);
  }
  const repeat = draft.days.length === 7 ? 'Every day' : draft.days.map(index => days[index].slice(0, 3)).join(', ') || 'No repeat days';
  return <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={onClose}>
    <KeyboardAvoidingView style={[sharedStyles.alertBackdrop, styles.backdrop]}
      behavior={Platform.select({ ios: 'padding', android: 'height' })}>
      <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Close quiet hours" onPress={onClose} />
      <SwipeableSheet style={styles.sheet} onDismiss={onClose}>
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={styles.sheetContent}>
          <View style={styles.heading}>
            <View style={styles.moon}><Icon name="Moon" size={24} color="#367DB4" /></View>
            <View style={styles.grow}>
              <Label size={18} weight={700} accessibilityRole="header">Quiet hours</Label>
              <Label size={11} color={secondary}>Preview a schedule for silent notifications</Label>
            </View>
          </View>
          <Label size={12} weight={400} color={secondary} style={styles.bodyCopy}>Preview a schedule that would keep notification sounds quiet. In-app alerts still appear.</Label>
          <View style={[styles.card, styles.quietToggle]}>
            <Preference title="Enable quiet hours" description="Use the schedule below" value={draft.enabled}
              onChange={enabled => change('enabled', enabled)} />
          </View>
          <Label size={11} color={secondary} weight={700}>SCHEDULE</Label>
          <View style={styles.card}>
            <TimeField label="Start time" time={draft.start} invalid={errorField === 'time' && (start === null || start === end)} onChange={value => change('start', value)} />
            <View style={styles.divider} />
            <TimeField label="End time" time={draft.end} invalid={errorField === 'time' && (end === null || start === end)} onChange={value => change('end', value)} />
          </View>
          <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={errorField === 'time' ? 'alert' : undefined}>
            {errorField === 'time' && <Label size={12} color={danger}>{error}</Label>}
          </View>
          <Label size={11} color={secondary}>{start !== null && end !== null && end < start ? 'Ends the next morning · ' : ''}Uses your phone’s local time</Label>
          <Label size={11} color={secondary} weight={700}>REPEAT</Label>
          <View style={styles.days}>
            {[days.slice(0, 4), days.slice(4)].map((row, rowIndex) => <View key={rowIndex} style={styles.dayRow}>
              {row.map(day => {
                const index = days.indexOf(day);
                const selected = draft.days.includes(index);
                return <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={day} accessibilityState={{ checked: selected }}
                  style={[styles.day, selected && styles.daySelected]} onPress={() => {
                    change('days', selected ? draft.days.filter(item => item !== index) : [...draft.days, index].sort((a, b) => a - b));
                  }}>
                  <Label size={12} weight={700} color={selected ? '#FFF' : ink}>{day[0]}</Label>
                </Pressable>;
              })}
            </View>)}
          </View>
          <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={errorField === 'days' ? 'alert' : undefined}>
            {errorField === 'days' && <Label size={12} color={danger}>{error}</Label>}
          </View>
          <View style={styles.scheduleSummary}>
            <Label size={12} weight={700}>{repeat} · {timeLabel(draft.start)}–{timeLabel(draft.end)}</Label>
            <Label size={11} color={secondary}>Preview only — device automation and the pod buzzer are unchanged.</Label>
          </View>
          <Pressable accessibilityRole="button" style={styles.save} onPress={save}><Label size={14} weight={700} color="#FFF">Save schedule</Label></Pressable>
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
    <Label size={12} color={secondary} style={styles.intro}>Choose what you hear from MoldGuard.</Label>
    <PreviewNotice>Preview notification settings — saved on this phone. Push delivery and sound are not connected.</PreviewNotice>
    <View style={[styles.card, styles.lift, styles.push]}>
      <Preference title="Push notifications (preview)" description="Saved preference; push delivery is not connected" value={preferences.push}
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
              <Label size={11} color={secondary} style={styles.description}>Preview a schedule for silent notifications</Label>
            </View>
            <Label size={11} color={secondary}>{preferences.quiet.enabled ? 'On' : 'Off'}</Label>
            <Label size={18} color={secondary}>›</Label>
          </Pressable>
        </>}
      </View>
    </View>)}
    <Label size={11} color={secondary} style={styles.footer}>Preferences are saved on this phone.</Label>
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
  bodyCopy: { lineHeight: 18 },
  quietToggle: { backgroundColor: '#F5F8FA' },
  timeInput: { width: 116, minHeight: 44, paddingVertical: 6, textAlign: 'center', color: '#23669D',
    fontFamily: 'Poppins_700Bold', fontSize: 16, borderRadius: 10, backgroundColor: '#E5F2FC' },
  timeInputInvalid: { borderWidth: 1.5, borderColor: danger, backgroundColor: '#FFF7F7' },
  errorSlot: { minHeight: 18, justifyContent: 'center', marginTop: -7 },
  days: { gap: 6 },
  dayRow: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  day: { width: 64, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF3F8' },
  daySelected: { backgroundColor: ink },
  scheduleSummary: { borderRadius: 13, padding: 12, gap: 4, backgroundColor: '#F1F5F8' },
  save: { minHeight: 48, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: ink },
});
