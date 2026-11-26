import MainTabs from './src/navigation/MainTabs';
import LegalDocument from './src/screens/legalDocument';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, Animated, BackHandler, Image, KeyboardAvoidingView, Modal,
  Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts, Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { Inter_500Medium } from '@expo-google-fonts/inter';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

const NAVY = '#2F4156';
const BLUE = '#577C8E';
const PALE = '#CBD9E6';
const TEAL = '#26A69A';
const demoAccounts = [
  { email: 'demo@example.com', password: 'MoldGuardDemo26!', name: 'Hayley', seeded: true },
  { email: 'new@example.com', password: 'MoldGuardNew26!', name: 'New User', seeded: false },
  { email: 'tour@example.com', password: 'MoldGuardTour26!', name: 'Tour Tester', seeded: false },
];
const INTRO_KEY = 'moldguard.intro.complete';
const DEMO_CODE = '339976';
const DEVICE = require('./assets/moldguard/device.png');
const slides = [
  { title: 'MOLDGUARD', description: 'Monitor. Protect. Prevent.' },
  { title: 'Device Control', description: 'Control your devices at any time.', photo: require('./assets/moldguard/device-control.png'), icon: '📱' },
  { title: 'Smart Microclimate Sensing', description: 'Automatically detect humidity spikes and virtual surface dew points in real time.', photo: require('./assets/moldguard/microclimate.png'), icon: '🌍', tall: true },
  { title: 'Predictive Trend Reports', description: 'Track humidity trends, virtual dew points, and dehumidifier runtime history.', photo: require('./assets/moldguard/trends.png'), icon: '🔍' },
  { title: 'Automated Protection', description: 'MoldGuard automatically triggers dehumidification whenever risk levels rise.', photo: require('./assets/moldguard/protection.png'), icon: '🛡️' },
];

function At({ x = 0, y, w = 390, h, style, children, ...props }) {
  return <View {...props} style={[{ position: 'absolute', left: x, top: y, width: w, height: h }, style]}>{children}</View>;
}

function Copy({ children, size = 12, color = BLUE, face = 'Poppins_500Medium', style, ...props }) {
  return <Text {...props} style={[{ color, fontFamily: face, fontSize: size, includeFontPadding: false }, style]}>{children}</Text>;
}

function Caption({ y, children, size, color, face, x = 0, w = 390, header }) {
  return <At x={x} y={y} w={w}><Copy accessibilityRole={header ? 'header' : undefined}
    size={size} color={color} face={face} style={styles.centerText}>{children}</Copy></At>;
}

function Button({ x, y, w, h = 39, label, onPress, secondary, intro, disabled }) {
  return <At x={x} y={y} w={w} h={h}>
    <Pressable accessibilityRole="button" disabled={disabled} hitSlop={4} onPress={onPress}
      style={({ pressed }) => [styles.fill, { borderRadius: intro ? 10 : 20,
        backgroundColor: secondary ? '#F5F5F5' : NAVY, opacity: pressed ? 0.75 : 1 }]}>
      <Copy size={13} color={secondary ? NAVY : '#FFF'} face={intro ? 'Poppins_500Medium' : 'Poppins_700Bold'}>{label}</Copy>
    </Pressable>
  </At>;
}

function Action({ children, onPress, bold, color = TEAL }) {
  return <Copy accessibilityRole="button" onPress={onPress} color={color} size={10}
    face={bold ? 'Poppins_700Bold' : 'Poppins_500Medium'} style={styles.underline}>{children}</Copy>;
}

function GoogleMark() {
  return <Svg width={24} height={24} viewBox="0 0 48 48">
    <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.2 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94a11.04 11.04 0 0 1-4.79 7.25l7.73 6c4.52-4.18 7.1-10.34 7.1-17.72z" />
    <Path fill="#FBBC05" d="M10.53 28.59a14.4 14.4 0 0 1 0-9.18l-7.98-6.19a24.02 24.02 0 0 0 0 21.56z" />
    <Path fill="#34A853" d="M24 48c6.48 0 11.94-2.13 15.92-5.79l-7.73-6c-2.15 1.45-4.92 2.3-8.19 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </Svg>;
}

function PasswordIcon({ visible }) {
  return <Svg width={17} height={17} viewBox="0 0 24 24" fill="none" stroke={BLUE} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
    <Path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
    {!visible && <><Path d="M3 3 21 21" stroke="#F9F9F9" strokeWidth={4} /><Path d="M3 3 21 21" /></>}
  </Svg>;
}

function Field({ y, label, visible, toggle, ...input }) {
  return <At x={34} y={y} w={322}>
    <Copy size={11} face="Poppins_600SemiBold" style={styles.label}>{label}</Copy>
    <View style={styles.inputBox}>
      <TextInput {...input} accessibilityLabel={label} style={styles.input} autoCorrect={false}
        selectionColor={TEAL} secureTextEntry={toggle ? !visible : undefined} />
      {toggle && <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        onPress={toggle} style={styles.eye}><PasswordIcon visible={visible} /></Pressable>}
    </View>
  </At>;
}

function VerificationMark() {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    let animation;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!active) return;
      if (reduced) { progress.setValue(1); return; }
      animation = Animated.spring(progress, { toValue: 1, useNativeDriver: true, speed: 15, bounciness: 8 });
      animation.start();
    }).catch(() => progress.setValue(1));
    return () => { active = false; animation?.stop(); };
  }, [progress]);
  return <Animated.View style={[styles.mark, {
    opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
    transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }],
  }]}>
    <Svg width={56} height={56} viewBox="0 0 56 56">
      <Path d="m13 28 10 10 20-21" fill="none" stroke="#FFF" strokeWidth={8} strokeLinejoin="miter" />
    </Svg>
  </Animated.View>;
}

export default function App() {
  const [ready, fontError] = useFonts({ Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold, Inter_500Medium });
  if (!ready && !fontError) return <View style={styles.page} />;
  return <SafeAreaProvider><MoldGuard /></SafeAreaProvider>;
}

function MoldGuard() {
  const { width } = useWindowDimensions();
  const scale = Math.min(width / 390, 1.2);
  const [screen, setScreen] = useState('splash');
  const [slide, setSlide] = useState(0);
  const [name, setName] = useState('');
  const [account, setAccount] = useState(null);
  const [previewAccounts, setPreviewAccounts] = useState(demoAccounts);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [leavingIntro, setLeavingIntro] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const signup = screen === 'signup';
  const page = slides[slide];
  const last = slide === slides.length - 1;

  function navigate(next) {
    setError('');
    setVisible(false);
    setScreen(next);
  }

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const seen = await AsyncStorage.getItem(INTRO_KEY).catch(() => null);
      if (active) setScreen(seen === 'yes' ? 'signin' : 'intro');
    }, 900);
    return () => { active = false; clearTimeout(timer); };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'intro' && slide > 0 && !leavingIntro) { setSlide(slide - 1); return true; }
      if (screen === 'verify') { navigate('signup'); return true; }
      if (['signup', 'verified', 'complete'].includes(screen)) {
        setPassword(''); navigate('signin'); return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [screen, slide, leavingIntro]);

  useEffect(() => {
    if (screen !== 'verified') return undefined;
    const timer = setTimeout(() => navigate('signin'), 2200);
    return () => clearTimeout(timer);
  }, [screen]);

  async function advanceIntro() {
    if (!last) { setSlide(slide + 1); return; }
    setLeavingIntro(true);
    try { await AsyncStorage.setItem(INTRO_KEY, 'yes'); }
    catch { Alert.alert('Preferences unavailable', 'The introduction may appear again next time.'); }
    finally { setLeavingIntro(false); navigate('signin'); }
  }

  function submit() {
    if (signup && !name.trim()) { setError('Enter your name.'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    if (signup ? password.length < 8 : !password) {
      setError(signup ? 'Use at least 8 characters.' : 'Enter your password.'); return;
    }
    if (signup && !accepted) { setError('Accept the terms to continue.'); return; }
    const normalized = email.trim().toLowerCase();
    const match = previewAccounts.find(item => item.email === normalized);
    if (signup) {
      if (match) { setError('An account already uses this email.'); return; }
      setCode('');
      navigate('verify');
      return;
    }
    if (!match || match.password !== password) { setError('Email or password is incorrect.'); return; }
    setAccount({ email: match.email, name: match.name, seeded: match.seeded });
    setPassword('');
    navigate('complete');
  }

  function verifySignup() {
    if (code !== DEMO_CODE) { setError('Enter the six-digit preview code.'); return; }
    setPreviewAccounts(current => [...current, { email: email.trim().toLowerCase(), password, name: name.trim(), seeded: false }]);
    setPassword('');
    navigate('verified');
  }

  if (screen === 'complete') return <MainTabs key={account.email} account={account} onSignOut={() => {
    setAccount(null);
    setEmail('');
    navigate('signin');
  }} />;

  if (screen === 'splash') return <View style={styles.page}>
    <StatusBar hidden />
    <LinearGradient colors={['#C3D7E3', '#FFFFFF']} style={styles.splash}>
      <Image source={DEVICE} resizeMode="contain" style={styles.splashDevice} />
      <View style={styles.wordmark} accessibilityLabel="MoldGuard">
        {'MOLDGUARD'.split('').map((letter, index) => {
          const offset = index - 4;
          return <Copy key={index} color={NAVY} size={18} face="Poppins_700Bold"
            style={{ transform: [{ translateY: -0.9 * offset * offset }, { rotate: `${-offset * 8}deg` }] }}>{letter}</Copy>;
        })}
      </View>
    </LinearGradient>
  </View>;

  return <SafeAreaView style={styles.page} edges={['left', 'right']}>
    <StatusBar hidden={false} barStyle="dark-content" />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.viewport}
        showsVerticalScrollIndicator={false} bounces={false}>
        <View style={{ width: 390 * scale, height: 844 * scale }}>
          <View style={{ width: 390, height: 844, transformOrigin: 'top left', transform: [{ scale }] }}>
            {screen === 'intro' && <>
              {page.photo ? <>
                <At x={63} y={page.tall ? 59 : 157} w={265} h={page.tall ? 364 : 265}>
                  <Image source={page.photo} style={styles.photo} resizeMode="cover" />
                </At>
                <At y={page.tall ? 325 : 340} h={159} style={styles.fill} pointerEvents="none">
                  <Copy size={105}>{page.icon}</Copy>
                </At>
                <Caption y={509} size={20} face="Poppins_700Bold" header>{page.title}</Caption>
                <Caption x={77} w={236} y={539} size={13} color={PALE}>{page.description}</Caption>
              </> : <>
                <At x={113} y={222} w={164} h={164}>
                  <Image source={DEVICE} style={styles.photo} resizeMode="contain" />
                </At>
                <Caption y={378} size={32} face="Poppins_700Bold" header>{page.title}</Caption>
                <Caption y={414} size={13} color={PALE} face="Poppins_400Regular">{page.description}</Caption>
              </>}
              <At y={739} h={8} style={styles.dots}>
                {slides.map((item, index) => <View key={item.title}
                  style={[styles.dot, { backgroundColor: index === slide ? PALE : '#E0EAF1' }]} />)}
              </At>
              {slide > 0 && !last && <Button x={33} y={768} w={154} h={33} label="Previous" intro secondary onPress={() => setSlide(slide - 1)} />}
              <Button x={slide === 0 || last ? 35 : 210} y={768}
                w={slide === 0 || last ? 328 : 154} h={slide === 0 || last ? 39 : 33}
                intro label={last ? 'Sign In' : 'Next'} onPress={advanceIntro} disabled={leavingIntro} />
            </>}

            {(screen === 'signin' || signup) && <>
              {signup && <At x={27} y={67} w={36} h={38}>
                <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" hitSlop={6}
                  onPress={() => { setPassword(''); navigate('signin'); }}>
                  <Copy size={25}>‹</Copy>
                </Pressable>
              </At>}
              <At x={136} y={signup ? 103 : 106} w={120} h={120}>
                <Image source={DEVICE} style={styles.photo} resizeMode="contain" />
              </At>
              <Caption y={signup ? 244 : 250} size={24} face="Poppins_700Bold" header>{signup ? 'Create Account' : 'Sign In'}</Caption>
              <Caption x={75} w={244} y={signup ? 280 : 286} size={12} color={PALE}>
                {signup ? 'Fill your information below or register with your social account.' : 'Hi! Welcome Back, you’ve been missed.'}
              </Caption>
              {signup && <Field y={331} label="Name" value={name} onChangeText={setName} autoComplete="name" />}
              <Field y={signup ? 398 : 336} label="Email" value={email} onChangeText={setEmail}
                autoComplete="email" autoCapitalize="none" keyboardType="email-address" />
              <Field y={signup ? 470 : 412} label="Password" value={password} onChangeText={setPassword}
                autoComplete={signup ? 'new-password' : 'current-password'} autoCapitalize="none"
                visible={visible} toggle={() => setVisible(!visible)} />
              {signup ? <At x={34} y={535} w={322} h={24} style={styles.terms}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel="Agree to Terms and Conditions"
                  accessibilityState={{ checked: accepted }} onPress={() => setAccepted(!accepted)}
                  style={styles.terms} hitSlop={5}>
                  <View style={styles.checkbox}><Copy color="#FFF" size={13}>{accepted ? '✓' : ''}</Copy></View>
                  <Copy color={NAVY} size={12} face="Inter_500Medium">Agree with</Copy>
                </Pressable>
                <Action onPress={() => setTermsOpen(true)}>Terms & Conditions</Action>
              </At> : <At x={233} y={474} w={123} style={styles.right}>
                <Action onPress={() => Alert.alert('Password reset', 'Password reset needs an authentication service.')}>Forgot Password?</Action>
              </At>}
              {!!error && <Caption y={signup ? 562 : 492} size={11} color="#A22E36">{error}</Caption>}
              <Button x={signup ? 34 : 36} y={signup ? 585 : 519} w={322} label={signup ? 'Sign Up' : 'Sign In'} onPress={submit} />
              <At x={74} y={signup ? 666 : 596} w={247} h={19} style={styles.divider}>
                <View style={styles.dividerLine} /><Copy size={10}>or sign in with</Copy><View style={styles.dividerLine} />
              </At>
              <At x={signup ? 175 : 170} y={signup ? 700 : 641} w={50} h={50}>
                <Pressable style={styles.google} accessibilityRole="button" accessibilityLabel="Sign in with Google"
                  onPress={() => Alert.alert('Google sign-in', 'Google sign-in needs an authentication service.')}>
                  <GoogleMark />
                </Pressable>
              </At>
              <At y={signup ? 790 : 743} style={styles.inline}>
                <Copy size={10}>{signup ? 'Already have an account? ' : 'Don’t have an account? '}</Copy>
                <Action bold onPress={() => { setPassword(''); navigate(signup ? 'signin' : 'signup'); }}>
                  {signup ? 'Sign In' : 'Sign Up'}
                </Action>
              </At>
            </>}

            {screen === 'verify' && <>
              <Caption y={158} size={24} face="Poppins_700Bold" header>Verify Code</Caption>
              <Caption y={193} size={12} color={PALE}>Please enter the code we just sent to email</Caption>
              <Caption y={211} size={12} color={TEAL}>{email.trim()}</Caption>
              <At x={43} y={263} w={305} h={45} style={styles.otp}>
                {Array.from({ length: 6 }, (_, index) => <View key={index} style={styles.otpBox}>
                  <Copy color="#212121" size={24} face="Poppins_700Bold">{code[index] ?? ''}</Copy>
                </View>)}
                <TextInput accessibilityLabel="Six-digit verification code" style={styles.otpInput}
                  value={code} onChangeText={value => { setCode(value.replace(/\D/g, '').slice(0, 6)); setError(''); }}
                  keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code"
                  caretHidden selectionColor="transparent" />
              </At>
              <Caption y={321} size={12} color={PALE}>Didn’t receive code?</Caption>
              <At y={340} style={styles.inline}><Action bold onPress={() => Alert.alert('Preview code', `Use ${DEMO_CODE} to verify.`)}>Resend Code</Action></At>
              {!!error && <Caption y={360} size={11} color="#A22E36">{error}</Caption>}
              <Button x={33} y={383} w={322} label="Verify"
                onPress={verifySignup} />
              <At y={435} style={styles.inline}><Action onPress={() => navigate('signup')}>Edit email</Action></At>
            </>}

            {screen === 'verified' && <>
              <Caption y={280} size={24} face="Poppins_700Bold" header>Successfully Verified!</Caption>
              <At x={143} y={345} w={104} h={104}><VerificationMark /></At>
            </>}

          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    {signup && termsOpen && <Modal animationType="slide" onRequestClose={() => setTermsOpen(false)}>
      <LegalDocument document="terms" onBack={() => setTermsOpen(false)} />
    </Modal>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFF' },
  viewport: { flexGrow: 1, alignItems: 'center', justifyContent: 'center' },
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  splashDevice: { width: 119, height: 102 },
  wordmark: { flexDirection: 'row', gap: 3 },
  centerText: { textAlign: 'center' },
  fill: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  underline: { textDecorationLine: 'underline' },
  photo: { width: '100%', height: '100%', borderRadius: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 3 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { height: 19, paddingLeft: 2 },
  inputBox: { height: 36, flexDirection: 'row', alignItems: 'center', borderRadius: 10,
    backgroundColor: '#F9F9F9', borderColor: '#D6DCE2', borderWidth: StyleSheet.hairlineWidth,
    shadowColor: NAVY, shadowOpacity: 0.25, shadowRadius: 2, shadowOffset: { width: 0, height: 0 }, elevation: 2 },
  input: { flex: 1, height: '100%', paddingHorizontal: 14, paddingVertical: 0, color: NAVY,
    fontFamily: 'Poppins_400Regular', fontSize: 13 },
  eye: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  checkbox: { width: 20, height: 20, borderRadius: 10, backgroundColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#8294A7' },
  google: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 25, backgroundColor: '#FFF',
    elevation: 3, shadowColor: NAVY, shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 2 } },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3 },
  otp: { flexDirection: 'row', gap: 7 },
  otpBox: { width: 45, height: 45, borderRadius: 10, backgroundColor: '#F9F9F9',
    alignItems: 'center', justifyContent: 'center', borderColor: '#DCE2E7', borderWidth: StyleSheet.hairlineWidth },
  otpInput: { ...StyleSheet.absoluteFillObject, color: 'transparent', padding: 0 },
  mark: { width: 104, height: 104, borderRadius: 52, backgroundColor: '#55D300', alignItems: 'center', justifyContent: 'center' },
});
