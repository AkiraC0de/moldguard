import FirstPodGuide from './firstPodGuide';
import * as ImagePicker from 'expo-image-picker';
import ProfileAvatar from '../components/dashboard/profileAvatar';
import ToggleSwitch from '../components/dashboard/toggleSwitch';
import { TextInput, useReducedMotion, useThemeStyles, useTheme } from '../components/dashboard/theme';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, BackHandler, Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label, ink } from '../components/dashboard/ui';
import { sharedStyles } from '../components/dashboard/sharedStyles';
import { QuietHours } from './notificationSettings';
import MeConnection from './meConnection';
import LegalDocument from './legalDocument';
import { changePassword } from '../lib/auth';

const product = require('../../assets/moldguard/device.png');
const slate = '#526A82';
const titles = {
  overview: 'Me', profile: 'Profile details', name: 'Name', password: 'Change Password', reset: 'Forgot Password',
  notifications: 'Notification Settings', system: 'System Notifications', quiet: 'Do Not Disturb',
  about: 'About', faq: 'Support & User Guide', licenses: 'Licenses',
  privacySettings: 'Privacy Settings', delete: 'Delete Account', request: 'Request Received', support: 'Contact support',
};
const parent = {
  profile: 'overview', name: 'profile', password: 'profile', reset: 'password', notifications: 'overview',
  system: 'notifications', quiet: 'notifications', about: 'overview', faq: 'overview',
  terms: 'about', privacy: 'about', licenses: 'about', privacySettings: 'about',
  delete: 'privacySettings', request: 'overview', support: 'faq',
};
const faq = [
  ['What is MoldGuard?', 'MoldGuard shows room moisture readings and helps you manage connected pods.'],
  ['How does MoldGuard detect mold risk?', 'It estimates risk using temperature, humidity, and the conditions that favor condensation.'],
  ['How do I pair a new device?', 'Use the + button in My Devices. Connection Mode lets you choose a nearby pod in the Bluetooth preview.'],
  ['What are Auto Protection and Safety Timers?', 'Auto Protection uses your selected thresholds. The safety timer adds a cooldown after continuous operation.'],
  ['Can I monitor multiple rooms?', 'Use online mode to view your pods together. Each pod can have its own room label.'],
  ['How do I delete my account or logs?', 'Open About application, then Privacy Settings to see the account and log controls.'],
];
const reasons = ['I’m not using the app.', 'I found another alternative.', 'The app contains too many ads.',
  'The app didn’t have the features I needed.', 'I’m not satisfied with the content.', 'The app was difficult to navigate.', 'Other.'];
const blankPasswords = { current: '', next: '', confirm: '' };

function Copy({ color, ...props }) {
  const dark = useTheme().dark;
  return <Label {...props} color={dark ? (color === slate ? '#B8C9D8' : '#F1F6FA') : color} />;
}

function Group({ children }) {
  const styles = useThemeStyles(baseStyles);
  const dark = useTheme().dark;
  return <View style={[styles.group, dark && styles.darkGroup]}>{children}</View>;
}

function Row({ title, icon, subtitle, value, onPress, toggle, onToggle }) {
  const styles = useThemeStyles(baseStyles);
  const dark = useTheme().dark;
  const content = <>
    {icon && <Icon name={icon} size={18} color={dark ? '#D9E6F0' : ink} />}
    <View style={styles.fill}>
      <Copy size={13}>{title}</Copy>
      {!!subtitle && <Copy size={11} weight={400} color={slate}>{subtitle}</Copy>}
    </View>
    {!!value && <Copy size={11} color={slate}>{value}</Copy>}
    {onPress && <Copy size={18} color={slate}>›</Copy>}
    {toggle !== undefined && <ToggleSwitch accessibilityLabel={title} value={toggle} onPress={() => onToggle(!toggle)} />}
  </>;
  return onPress ? <Pressable accessibilityRole="button" hitSlop={{ top: 2, bottom: 2 }} style={styles.row} onPress={onPress}>{content}</Pressable>
    : <View style={styles.row}>{content}</View>;
}

function Action({ title, onPress, secondary, danger }) {
  const styles = useThemeStyles(baseStyles);
  return <Pressable accessibilityRole="button" style={[styles.button, secondary && styles.secondary, danger && baseStyles.danger]} onPress={onPress}>
    <Label color={secondary ? ink : '#FFF'} size={14} weight={700}>{title}</Label>
  </Pressable>;
}

function Field({ label, value, onChange, password = false, multiline = false, inputRef, returnKeyType, onSubmitEditing }) {
  const styles = useThemeStyles(baseStyles);
  const [visible, setVisible] = useState(false);
  const dark = useTheme().dark;
  return <View style={styles.field}>
    <Copy size={12}>{label}</Copy>
    <View style={[styles.fieldBox, dark && styles.darkGroup]}>
      <TextInput ref={inputRef} accessibilityLabel={label} value={value} onChangeText={onChange}
        autoCapitalize={password ? 'none' : 'sentences'} autoCorrect={!password}
        secureTextEntry={password && !visible} multiline={multiline}
        returnKeyType={returnKeyType} onSubmitEditing={onSubmitEditing}
        style={[styles.input, dark && styles.darkInput, multiline && styles.multiline]} />
      {password && <Pressable accessibilityRole="button" accessibilityLabel={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`}
        style={styles.eye} onPress={() => setVisible(!visible)}>
        <Icon name="Eye" size={18} color={dark ? '#D9E6F0' : ink} />
      </Pressable>}
    </View>
  </View>;
}

function Confirmation({ type, onClose, onAccept }) {
  const styles = useThemeStyles(baseStyles);
  const reduceMotion = useReducedMotion();
  const logout = type === 'logout';
  const remove = type === 'delete';
  return <Modal transparent animationType={reduceMotion ? 'none' : 'fade'} statusBarTranslucent onRequestClose={onClose}>
    <View style={styles.dialogBackdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close confirmation" />
      <View style={styles.dialog} accessibilityViewIsModal>
        <Icon name={logout ? 'Logout' : 'Risk'} size={44} />
        <Label size={17} weight={700}>{logout ? 'Log Out' : remove ? 'Delete Account' : 'Clear Sensor & Relay Logs'}</Label>
        <Label size={13} style={styles.center}>{logout ? 'Are you sure you want to log out?' :
          remove ? 'Continue with the demo account deletion request?' : 'Clear the sensor and relay log history in this preview?'}</Label>
        <View style={styles.dialogActions}>
          <View style={styles.fill}><Action secondary={!remove} danger={remove} title={remove ? 'No, Keep It' : 'Cancel'} onPress={onClose} /></View>
          <View style={styles.fill}><Action secondary={remove} title={remove ? 'Yes, Delete It' : logout ? 'Yes' : 'Clear'} onPress={onAccept} /></View>
        </View>
      </View>
    </View>
  </Modal>;
}

export default function Me({ profile, onProfileChange, avatar, devices, preferences, onPreferencesChange, onSignOut, connectionRequest, onConnectionRequestHandled, footer }) {
  const styles = useThemeStyles(baseStyles);
  const [page, setPage] = useState('overview');
  const [choosingPhoto, setChoosingPhoto] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [sheet, setSheet] = useState(null);
  useEffect(() => {
    if (!connectionRequest) return;
    setSheet('connection');
    onConnectionRequestHandled();
  }, [connectionRequest, onConnectionRequestHandled]);
  const [name, setName] = useState('');
  const [passwords, setPasswords] = useState(blankPasswords);
  const [savingPassword, setSavingPassword] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [search, setSearch] = useState('');
  const [expanded, setExpanded] = useState(null);
  const [checked, setChecked] = useState([]);
  const [message, setMessage] = useState('');
  const nameFieldRef = useRef(null);
  const currentPasswordRef = useRef(null);
  const nextPasswordRef = useRef(null);
  const confirmPasswordRef = useRef(null);
  const { dark, setDark } = useTheme();
  function open(next) { setFeedback(''); setPage(next); }
  function back() { open(parent[page] ?? 'overview'); }
  useEffect(() => {
    if (page === 'overview') return undefined;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { open(parent[page] ?? 'overview'); return true; });
    return () => subscription.remove();
  }, [page]);
  function updateProfile(key, value) { onProfileChange(current => ({ ...current, [key]: value })); }
  async function chooseProfilePhoto() {
    setChoosingPhoto(true);
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.5,
        base64: true,
      });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset?.base64) throw new Error('Image data unavailable');
      if (asset.base64.length > 1500000) {
        Alert.alert('Photo is too large', 'Choose a smaller image for your profile.');
        return;
      }
      const mimeType = Platform.OS === 'web' ? asset.mimeType || 'image/jpeg' : 'image/jpeg';
      updateProfile('photoUri', 'data:' + mimeType + ';base64,' + asset.base64);
    } catch {
      Alert.alert('Could not change photo', 'Try choosing another image.');
    } finally {
      setChoosingPhoto(false);
    }
  }
  function updatePreference(key, value) { onPreferencesChange(current => ({ ...current, [key]: value })); }
  async function saveForm() {
    if (page === 'name') {
      const clean = name.trim();
      if (!clean) { setFeedback('Enter a name to continue.'); nameFieldRef.current?.focus(); return; }
      updateProfile('name', clean);
      open('profile');
      return;
    }
    if (savingPassword) return;
    if (!passwords.current || passwords.next.length < 8 || passwords.confirm !== passwords.next) {
      setFeedback('Enter your current password and matching new passwords of at least 8 characters.');
      if (!passwords.current) currentPasswordRef.current?.focus();
      else if (passwords.next.length < 8) nextPasswordRef.current?.focus();
      else confirmPasswordRef.current?.focus();
      return;
    }
    setSavingPassword(true);
    setFeedback('');
    try {
      await changePassword(passwords.current, passwords.next);
      setPasswords(blankPasswords);
      setFeedback('Password changed. Please sign in again.');
      // Web Alert.alert is a no-op, so sign out immediately after the server
      // revokes every session. Native keeps the alert as a confirmation notice.
      if (Platform.OS === 'web') {
        onSignOut?.();
      } else {
        Alert.alert('Password changed', 'Sign in again with your new password.', [
          { text: 'OK', onPress: () => onSignOut?.() },
        ]);
      }
    } catch (error) {
      setFeedback(error?.message || 'Could not change your password. Please try again.');
    } finally {
      setSavingPassword(false);
    }
  }
  function editPassword() { setPasswords(blankPasswords); open('password'); }
  const isOverview = page === 'overview';
  const form = page === 'name' || page === 'password';
  const visibleFaq = faq.filter(([question, answer]) => `${question} ${answer}`.toLowerCase().includes(search.trim().toLowerCase()));
  if (page === 'terms' || page === 'privacy') {
    return <LegalDocument key={page} document={page} onBack={back}
      onPrivacySettings={page === 'privacy' ? () => open('privacySettings') : undefined} />;
  }

  return <LinearGradient colors={dark ? ['#253748', '#111D2A'] : ['#FFFFFF', '#C7D9E5']} style={sharedStyles.screen}>
      <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
      <SafeAreaView edges={isOverview ? ['top', 'left', 'right'] : ['top', 'bottom', 'left', 'right']} style={sharedStyles.screen}>
        <View style={styles.toolbar}>
          <View style={styles.toolbarButton}>
            {!isOverview && <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.toolbarButton}>
              <Icon name="Back" size={20} color={dark ? '#F1F6FA' : slate} />
            </Pressable>}
          </View>
          <Copy size={16} weight={700} accessibilityRole="header">{titles[page]}</Copy>
          <View style={styles.toolbarButton}>
            {isOverview && <View style={styles.toolbarActions}>
            </View>}
            {form && <Pressable accessibilityRole="button" accessibilityState={{ busy: savingPassword, disabled: savingPassword }}
              disabled={savingPassword} onPress={saveForm} style={styles.toolbarSave}>
              <Copy size={13} weight={600}>{savingPassword ? 'Saving…' : 'Save'}</Copy>
            </Pressable>}
          </View>
        </View>
        <KeyboardAvoidingView style={sharedStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView key={page} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {isOverview && <>
              <Group><View style={styles.profileRow}>
                <ProfileAvatar name={profile.name} source={avatar} size={48} />
                <View style={styles.fill}><Copy size={13} weight={700}>{profile.name}</Copy><Copy size={11} color={slate}>{profile.email}</Copy></View>
              </View></Group>
              <Copy size={11} weight={700} color={slate} style={styles.section}>Other Settings</Copy>
              <Group>
                <Row title="Profile details" icon="Me" onPress={() => open('profile')} />
                <Row title="Password" icon="Lock" onPress={editPassword} />
                <Row title="Notifications" icon="Bell" onPress={() => open('notifications')} />
                <Row title="Connection Mode" icon="Wifi" value={profile.mode === 'bluetooth' ? 'Bluetooth' : 'Online'} onPress={() => setSheet('connection')} />
                <Row title="Dark Mode" icon="Moon" toggle={dark} onToggle={setDark} />
              </Group>
              <Group>
                <Row title="About application" icon="Info" onPress={() => open('about')} />
                <Row title="Support & User Guide" icon="Info" onPress={() => open('faq')} />
              </Group>
            </>}
            {page === 'profile' && <>
              <View style={styles.hero}>
                <Pressable style={styles.avatarEdit} accessibilityRole="button" accessibilityLabel="Change profile photo"
                  accessibilityState={{ disabled: choosingPhoto }} disabled={choosingPhoto} onPress={chooseProfilePhoto}>
                  <ProfileAvatar name={profile.name} source={avatar} size={94} style={styles.avatarBorder} />
                  <View style={styles.cameraBadge}><Icon name="Camera" size={19} /></View>
                </Pressable>
                <Copy size={20} weight={700}>{profile.name}</Copy><Copy size={11} color={slate}>{profile.email}</Copy></View>
              <Group>
                <Row title="Name" icon="Me" onPress={() => { setName(profile.name); open('name'); }} />
                <Row title="Change Password" icon="Lock" onPress={editPassword} />
              </Group>
            </>}
            {page === 'name' && <Field label="Name" value={name} onChange={setName} inputRef={nameFieldRef}
              returnKeyType="done" onSubmitEditing={saveForm} />}
            {page === 'password' && <>
              <Field label="Current Password" value={passwords.current} inputRef={currentPasswordRef} returnKeyType="next"
                onChange={value => setPasswords(current => ({ ...current, current: value }))} password
                onSubmitEditing={() => nextPasswordRef.current?.focus()} />
              <Field label="New Password" value={passwords.next} inputRef={nextPasswordRef} returnKeyType="next"
                onChange={value => setPasswords(current => ({ ...current, next: value }))} password
                onSubmitEditing={() => confirmPasswordRef.current?.focus()} />
              <Field label="Confirm Password" value={passwords.confirm} inputRef={confirmPasswordRef} returnKeyType="done"
                onChange={value => setPasswords(current => ({ ...current, confirm: value }))} password
                onSubmitEditing={saveForm} />
            </>}
            {form && <View style={styles.feedbackSlot} accessibilityLiveRegion="polite">
              {!!feedback && <Copy size={12}>{feedback}</Copy>}
            </View>}
            {page === 'reset' && <>
              <Copy size={12}>Preview a password reset for {profile.email}.</Copy>
              <Action title="Request reset" onPress={() => setFeedback('Password reset preview complete.')} />
            </>}
            {page === 'notifications' && <>
              <Copy size={11} weight={700} color={slate} style={styles.section}>System Notifications</Copy>
              <Group><Row title="System" subtitle="Official messages, device sharing, new devices" onPress={() => open('system')} /></Group>
              <Copy size={11} weight={700} color={slate} style={styles.section}>Device Notifications</Copy>
              <Group><Row title="Device" toggle={preferences.push} onToggle={value => updatePreference('push', value)} /></Group>
              <Copy size={11} weight={700} color={slate} style={styles.section}>Do not disturb</Copy>
              <Group><Row title="Do Not Disturb" subtitle={preferences.quiet.enabled ? 'Scheduled quiet hours' : 'None'} onPress={() => open('quiet')} /></Group>
            </>}
            {page === 'system' && [['sharing', 'Device Sharing'], ['firmware', 'Firmware Update'], ['newDevice', 'New Device Found']].map(([key, title]) =>
              <Group key={key}><Row title={title} toggle={preferences.system?.[key] ?? false}
                onToggle={value => onPreferencesChange(current => ({ ...current, system: { ...current.system, [key]: value } }))} /></Group>)}
            {page === 'quiet' && <>
              <Group><Row title="Do Not Disturb" subtitle={preferences.quiet.enabled ? 'Scheduled quiet hours' : 'None'}
                toggle={preferences.quiet.enabled} onToggle={enabled => onPreferencesChange(current => ({
                  ...current, quiet: { ...current.quiet, enabled, days: current.quiet.days.length ? current.quiet.days : [0, 1, 2, 3, 4, 5, 6] },
                }))} /></Group>
              <Copy size={11}>Keep notification sounds quiet during your scheduled time.</Copy>
              <Group><Row title="Edit quiet hours" onPress={() => setSheet('quiet')} /></Group>
            </>}
            {page === 'about' && <>
              <View style={styles.hero}><Image source={product} style={styles.product} resizeMode="contain" accessible={false} />
                <Copy size={20} weight={700}>MoldGuard</Copy><Copy size={11} color={slate}>Mobile prototype</Copy></View>
              <Group>{[['terms', 'Terms of Use'], ['privacy', 'Privacy Policy'], ['licenses', 'Licenses'], ['privacySettings', 'Privacy Settings']].map(([key, title]) =>
                <Row key={key} title={title} onPress={() => open(key)} />)}</Group>
            </>}
            {page === 'faq' && <>
              <Copy size={13} style={styles.center}>We’re here to help with MoldGuard.</Copy>
              <Group><Row title="Welcome to MoldGuard" icon="Info" onPress={() => setGuideOpen(true)} /></Group>
              <Field label="Search FAQ" value={search} onChange={setSearch} />
              <Copy weight={700}>FAQ</Copy>
              <Group>{visibleFaq.map(([question, answer]) => <View key={question}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded === question }}
                  onPress={() => setExpanded(expanded === question ? null : question)} style={styles.row}>
                  <Copy size={12} style={styles.fill}>{question}</Copy><Copy size={17}>{expanded === question ? '−' : '+'}</Copy>
                </Pressable>
                {expanded === question && <Copy size={11} color={slate} style={styles.answer}>{answer}</Copy>}
              </View>)}</Group>
              {!visibleFaq.length && <Copy size={11}>No matching questions.</Copy>}
            </>}
            {page === 'support' && <>
              <Field label="Your message" value={message} onChange={setMessage} multiline />
              <Action title="Save draft" onPress={() => { if (message.trim()) setFeedback('Support draft saved for this session.'); }} />
            </>}
            {page === 'licenses' && <Copy size={12}>Third-party app components include React Native, Expo, and the Poppins font family.</Copy>}
            {page === 'privacySettings' && <>
              <Group><Row title="Telemetry & Analytics Sharing" toggle={profile.telemetry ?? true} onToggle={value => updateProfile('telemetry', value)} /></Group>
              <Copy size={11}>Preview the preference for sharing anonymized sensor and relay runtime data.</Copy>
              <Group><Row title="Continuous Environmental Logging" toggle={profile.logging ?? true} onToggle={value => updateProfile('logging', value)} /></Group>
              <Copy size={11}>Preview the preference for retaining humidity and temperature history.</Copy>
              <Group><Row title="Clear Sensor & Relay Logs" onPress={() => setSheet('logs')} /></Group>
              <Copy size={11}>This prototype uses sample readings.</Copy>
            </>}
            {page === 'delete' && <>
              <Copy size={16} weight={700}>Are you sure you want to delete your account?</Copy>
              <Copy size={12}>Account deletion would remove your profile and activity history. You can preview the confirmation and feedback steps here.</Copy>
            </>}
            {page === 'request' && <>
              <Copy size={12}>Your demo deletion request was received.</Copy>
              <Copy size={16} weight={700}>Why did you decide to leave this app?</Copy>
              <Copy size={11}>Give optional feedback to help us improve.</Copy>
              {reasons.map(reason => <Pressable key={reason} accessibilityRole="checkbox" accessibilityState={{ checked: checked.includes(reason) }}
                style={styles.reason} onPress={() => setChecked(current => current.includes(reason) ? current.filter(item => item !== reason) : [...current, reason])}>
                <Copy size={17}>{checked.includes(reason) ? '☑' : '☐'}</Copy><Copy size={11} style={styles.fill}>{reason}</Copy>
              </Pressable>)}
            </>}
            {!!feedback && !form && <Copy size={12} accessibilityLiveRegion="polite">{feedback}</Copy>}
          </ScrollView>
          <View style={styles.footer}>
            {isOverview && <Action secondary title="Log Out" onPress={() => setSheet('logout')} />}
            {page === 'password' && <Pressable accessibilityRole="button" onPress={() => { setPasswords(blankPasswords); open('reset'); }}>
              <Copy size={12} color={slate} style={styles.link}>Forgot Password?</Copy>
            </Pressable>}
            {page === 'faq' && <><Copy size={12} weight={700} style={styles.center}>Still stuck?</Copy><Action title="Send a message" onPress={() => open('support')} /></>}
            {page === 'privacySettings' && <Action secondary title="Delete Account" onPress={() => open('delete')} />}
            {page === 'delete' && <><Action danger title="Delete Account" onPress={() => setSheet('delete')} /><Action secondary title="Go Back" onPress={back} /></>}
            {page === 'request' && <Action title="Done" onPress={onSignOut} />}
          </View>
        </KeyboardAvoidingView>
        {isOverview && footer}
      </SafeAreaView>
      {sheet === 'connection' && <MeConnection mode={profile.mode} devices={devices} selectedId={profile.pairedPod}
        onClose={() => setSheet(null)} onSave={(mode, pairedPod) => {
          onProfileChange(current => ({ ...current, mode, pairedPod }));
          setSheet(null);
        }} />}
      {sheet === 'quiet' && <QuietHours schedule={preferences.quiet} onClose={() => setSheet(null)}
        onSave={quiet => { updatePreference('quiet', quiet); setSheet(null); }} />}
      {guideOpen && <FirstPodGuide onClose={() => setGuideOpen(false)} />}
      {['logout', 'delete', 'logs'].includes(sheet) && <Confirmation type={sheet} onClose={() => setSheet(null)} onAccept={() => {
        setSheet(null);
        if (sheet === 'logout') onSignOut();
        else if (sheet === 'delete') { setChecked([]); open('request'); }
        else setFeedback('No locally recorded sensor or relay logs in this preview.');
      }} />}
    </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  fill: { flex: 1 },
  toolbar: { alignSelf: 'center', width: '100%', maxWidth: 560, minHeight: 48, paddingHorizontal: 12,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  toolbarButton: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  toolbarSave: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  toolbarActions: { position: 'absolute', right: 0, flexDirection: 'row' },
  compactAction: { width: 32, height: 40, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 18, paddingTop: 8, paddingBottom: 12, gap: 12 },
  group: { backgroundColor: '#FFF', borderRadius: 16, paddingHorizontal: 11, shadowColor: ink, shadowOpacity: 0.17,
    shadowRadius: 2, shadowOffset: { width: 0, height: 2 }, elevation: 1 },
  darkGroup: { backgroundColor: '#30475D', borderColor: '#405A70' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#CBD9E377' },
  profileRow: { minHeight: 70, flexDirection: 'row', alignItems: 'center', gap: 10 },
  avatarEdit: { marginBottom: 7 },
  avatarBorder: { borderWidth: 2, borderColor: ink },
  cameraBadge: { position: 'absolute', bottom: 0, right: -1, width: 33, height: 33, borderRadius: 17,
    alignItems: 'center', justifyContent: 'center', backgroundColor: '#E5F0F8' },
  product: { width: 112, height: 112 },
  hero: { alignItems: 'center', gap: 3, paddingVertical: 15 },
  section: { marginTop: 5, letterSpacing: 0.4, textTransform: 'uppercase' },
  field: { gap: 4 },
  fieldBox: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 16, paddingHorizontal: 12, backgroundColor: '#FFF',
    borderWidth: 1, borderColor: '#DAE5EE' },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingVertical: 9, color: ink, fontFamily: 'Poppins_500Medium', fontSize: 16 },
  darkInput: { color: '#EFF5FA' },
  multiline: { minHeight: 105, textAlignVertical: 'top', paddingTop: 12 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  footer: { alignSelf: 'center', width: '100%', maxWidth: 560, paddingHorizontal: 18, paddingVertical: 7, gap: 7 },
  button: { backgroundColor: ink, borderRadius: 16, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 9 },
  secondary: { borderWidth: 1, borderColor: '#AFC1CF', backgroundColor: '#EFF5F9' },
  danger: { backgroundColor: '#2F4157' },
  center: { textAlign: 'center' },
  link: { textAlign: 'center', textDecorationLine: 'underline', paddingVertical: 10, minHeight: 44 },
  answer: { paddingVertical: 8 },
  reason: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingVertical: 4 },
  feedbackSlot: { minHeight: 18, justifyContent: 'center' },
  dialogBackdrop: { ...sharedStyles.alertBackdrop, alignItems: 'center', justifyContent: 'center', padding: 24 },
  dialog: { width: '100%', maxWidth: 345, borderRadius: 19, alignItems: 'center', gap: 12, padding: 19, backgroundColor: '#FFF' },
  dialogActions: { flexDirection: 'row', alignSelf: 'stretch', gap: 8 },
});
