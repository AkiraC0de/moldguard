import MainTabs from './src/navigation/MainTabs';
import LegalDocument from './src/screens/legalDocument';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, Alert, Animated, BackHandler, Image, KeyboardAvoidingView, Modal,
  PanResponder, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { useFonts, Poppins_400Regular, Poppins_500Medium, Poppins_600SemiBold, Poppins_700Bold } from '@expo-google-fonts/poppins';
import { Inter_500Medium } from '@expo-google-fonts/inter';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  signIn, signUpRequest, signUpVerify, resendSignUpCode, signInWithGoogle, signOut,
  requestPasswordReset, verifyPasswordReset, confirmPasswordReset, restoreSession,
} from './src/lib/auth';
import { consumeGoogleRedirect, googleConfigured, startGoogleSignIn } from './src/lib/google';

const NAVY = '#2F4156';
const BLUE = '#577C8E';
const PALE = '#CBD9E6';
const MUTED = '#5E7A90';
const TEAL = '#26A69A';
const INTRO_KEY = 'moldguard.intro.complete';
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
    <Pressable accessibilityRole="button" disabled={disabled} hitSlop={6} onPress={onPress}
      style={({ pressed }) => [styles.fill, { borderRadius: intro ? 10 : 20,
        backgroundColor: secondary ? '#F5F5F5' : NAVY, opacity: pressed ? 0.75 : 1 }]}>
      <Copy size={13} color={secondary ? NAVY : '#FFF'} face={intro ? 'Poppins_500Medium' : 'Poppins_700Bold'}>{label}</Copy>
    </Pressable>
  </At>;
}

function Action({ children, onPress, bold, color = TEAL }) {
  return <Pressable accessibilityRole="button" hitSlop={14} onPress={onPress}>
    <Copy color={color} size={10} face={bold ? 'Poppins_700Bold' : 'Poppins_500Medium'} style={styles.underline}>{children}</Copy>
  </Pressable>;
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

function Field({ y, label, visible, toggle, invalid, ...input }) {
  return <At x={34} y={y} w={322}>
    <Copy size={11} face="Poppins_600SemiBold" style={styles.label}>{label}</Copy>
    <View style={[styles.inputBox, invalid && styles.inputBoxInvalid]}>
      <TextInput {...input} accessibilityLabel={label} aria-invalid={invalid || undefined} style={styles.input} autoCorrect={false}
        selectionColor={TEAL} secureTextEntry={toggle ? !visible : undefined} />
      {toggle && <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState(null);
  const otpRef = useRef(null);
  const resetOtpRef = useRef(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [leavingIntro, setLeavingIntro] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const signup = screen === 'signup';
  const page = slides[slide];
  const last = slide === slides.length - 1;

  function navigate(next) {
    setError('');
    setNotice('');
    setVisible(false);
    setScreen(next);
  }

  useEffect(() => {
    let active = true;
    (async () => {
      const redirect = consumeGoogleRedirect();
      if (redirect?.error) {
        setError(redirect.error);
        setScreen('signin');
        return;
      }
      if (redirect?.idToken) {
        try {
          const user = await signInWithGoogle(redirect.idToken);
          if (!active) return;
          setAccount(user);
          setScreen('complete');
        } catch (failure) {
          if (!active) return;
          setError(failure.message);
          setScreen('signin');
        }
        return;
      }

      const restored = await restoreSession();
      if (!active) return;
      if (restored?.user) {
        setAccount(restored.user);
        setScreen('complete');
        return;
      }
      const seen = await AsyncStorage.getItem(INTRO_KEY).catch(() => null);
      if (active) setScreen(seen === 'yes' ? 'signin' : 'intro');
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'intro' && slide > 0 && !leavingIntro) { setSlide(slide - 1); return true; }
      if (screen === 'verify') { navigate('signup'); return true; }
      if (['forgot', 'reset', 'reset-new'].includes(screen)) { setPassword(''); navigate('signin'); return true; }
      if (['signup', 'verified'].includes(screen)) {
        setPassword(''); navigate('signin'); return true;
      }
      return false;
    });
    return () => subscription.remove();
  }, [screen, slide, leavingIntro]);

  useEffect(() => {
    if (screen !== 'verified') return undefined;
    const timer = setTimeout(() => setScreen(account ? 'complete' : 'signin'), 2200);
    return () => clearTimeout(timer);
  }, [screen, account]);

  async function advanceIntro() {
    if (!last) { setSlide(slide + 1); return; }
    setLeavingIntro(true);
    try { await AsyncStorage.setItem(INTRO_KEY, 'yes'); }
    catch { Alert.alert('Preferences unavailable', 'The introduction may appear again next time.'); }
    finally { setLeavingIntro(false); navigate('signin'); }
  }

  const introSwipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) =>
      Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx <= -50) advanceIntro();
      else if (gesture.dx >= 50 && slide > 0 && !leavingIntro) setSlide(slide - 1);
    },
  }), [slide, leavingIntro]);

  // ponytail: RN Web's responder system ignores mouse drags here; native uses PanResponder.
  const introRef = useRef(null);
  useEffect(() => {
    if (Platform.OS !== 'web' || screen !== 'intro') return undefined;
    const node = introRef.current;
    if (!node) return undefined;
    let startX = null;
    let startY = null;
    const onDown = event => { startX = event.clientX; startY = event.clientY; };
    const onUp = event => {
      if (startX === null) { return; }
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      startX = null;
      startY = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
      if (dx < 0) advanceIntro();
      else if (slide > 0 && !leavingIntro) setSlide(slide - 1);
    };
    node.addEventListener('pointerdown', onDown);
    node.addEventListener('pointerup', onUp);
    return () => {
      node.removeEventListener('pointerdown', onDown);
      node.removeEventListener('pointerup', onUp);
    };
  }, [screen, slide, leavingIntro]);

  function clearError(field) {
    if (field && errorField && field !== errorField) return;
    if (error) setError('');
    if (errorField) setErrorField(null);
  }

  async function submit() {
    if (busy) return;
    if (signup && !name.trim()) { setError('Enter your name.'); setErrorField('name'); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); setErrorField('email'); return; }
    if (signup ? password.length < 8 : !password) {
      setError(signup ? 'Use at least 8 characters.' : 'Enter your password.'); setErrorField('password'); return;
    }
    if (signup && !accepted) { setError('Accept the terms to continue.'); setErrorField('terms'); return; }

    setBusy(true);
    setError('');
    setErrorField(null);
    try {
      if (signup) {
        await signUpRequest({ name: name.trim(), email: email.trim().toLowerCase(), password });
        setCode('');
        navigate('verify');
      } else {
        const user = await signIn(email.trim().toLowerCase(), password);
        setAccount(user);
        setPassword('');
        navigate('complete');
      }
    } catch (failure) {
      setError(failure.message);
      setErrorField(failure.status === 401 ? 'password' : null);
    } finally {
      setBusy(false);
    }
  }

  async function verifySignup() {
    if (busy) return;
    if (!/^\d{6}$/.test(code)) { setError('Enter the six-digit code from your email.'); setErrorField('code'); return; }
    setBusy(true);
    setError('');
    setErrorField(null);
    try {
      const user = await signUpVerify(email.trim().toLowerCase(), code);
      setAccount(user);
      setPassword('');
      navigate('verified');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function resendCode() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await resendSignUpCode(email.trim().toLowerCase());
      setNotice('A new code is on its way. Check your inbox and spam folder.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendResetCode() {
    if (busy) return;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); setErrorField('email'); return; }
    setBusy(true);
    setError('');
    setErrorField(null);
    try {
      await requestPasswordReset(email.trim().toLowerCase());
      setResetCode('');
      navigate('reset');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function checkResetCode() {
    if (busy) return;
    if (!/^\d{6}$/.test(resetCode)) { setError('Enter the six-digit code from your email.'); setErrorField('code'); return; }
    setBusy(true);
    setError('');
    setErrorField(null);
    try {
      const token = await verifyPasswordReset(email.trim().toLowerCase(), resetCode);
      setResetToken(token);
      setResetPassword('');
      navigate('reset-new');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function saveNewPassword() {
    if (busy) return;
    if (resetPassword.length < 8) { setError('Use at least 8 characters.'); setErrorField('password'); return; }
    setBusy(true);
    setError('');
    setErrorField(null);
    try {
      await confirmPasswordReset(resetToken, resetPassword);
      setResetToken('');
      setResetCode('');
      setPassword('');
      navigate('signin');
      setNotice('Password updated. Sign in with your new password.');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function continueWithGoogle() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await startGoogleSignIn();
      if (result?.error) throw new Error(result.error);
      if (result?.idToken) {
        const user = await signInWithGoogle(result.idToken);
        setAccount(user);
        navigate('complete');
      }
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await signOut(account ? await restoreSession() : null);
    setAccount(null);
    setEmail('');
    setPassword('');
    navigate('signin');
  }

  if (screen === 'complete') return <MainTabs key={account.email} account={account} onSignOut={handleSignOut} />;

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
        scrollEnabled={screen !== 'intro'} showsVerticalScrollIndicator={false} bounces={false}>
        <View style={{ width: 390 * scale, height: 844 * scale }}>
          <View style={{ width: 390, height: 844, transformOrigin: 'top left', transform: [{ scale }] }}>
            {screen === 'intro' && <View ref={introRef} style={StyleSheet.absoluteFill} {...introSwipe.panHandlers}>
              {page.photo ? <>
                <At x={63} y={page.tall ? 59 : 157} w={265} h={page.tall ? 364 : 265}>
                  <Image source={page.photo} style={styles.photo} resizeMode="cover" />
                </At>
                <At y={page.tall ? 325 : 340} h={159} style={styles.fill} pointerEvents="none">
                  <Copy size={105}>{page.icon}</Copy>
                </At>
                <Caption y={509} size={20} face="Poppins_700Bold" header>{page.title}</Caption>
                <Caption x={77} w={236} y={539} size={13} color={MUTED}>{page.description}</Caption>
              </> : <>
                <At x={113} y={222} w={164} h={164}>
                  <Image source={DEVICE} style={styles.photo} resizeMode="contain" />
                </At>
                <Caption y={378} size={32} face="Poppins_700Bold" header>{page.title}</Caption>
                <Caption y={414} size={13} color={MUTED} face="Poppins_400Regular">{page.description}</Caption>
              </>}
              <At y={739} h={8} style={styles.dots}>
                {slides.map((item, index) => <Pressable key={item.title} onPress={() => setSlide(index)}
                  hitSlop={10} accessibilityRole="button" accessibilityLabel={'Slide ' + (index + 1)}
                  style={[styles.dot, { backgroundColor: index === slide ? PALE : '#E0EAF1' }]} />)}
              </At>
              {slide > 0 && !last && <Button x={33} y={768} w={154} h={33} label="Previous" intro secondary onPress={() => setSlide(slide - 1)} />}
              <Button x={slide === 0 || last ? 35 : 210} y={768}
                w={slide === 0 || last ? 328 : 154} h={slide === 0 || last ? 39 : 33}
                intro label={last ? 'Sign In' : 'Next'} onPress={advanceIntro} disabled={leavingIntro} />
            </View>}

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
              <Caption x={75} w={244} y={signup ? 280 : 286} size={12} color={MUTED}>
                {signup ? 'Fill your information below or register with your social account.' : 'Hi! Welcome Back, you’ve been missed.'}
              </Caption>
              {signup && <Field y={331} label="Name" value={name} onChangeText={value => { setName(value); clearError('name'); }}
                autoComplete="name" invalid={errorField === 'name'} returnKeyType="next" autoFocus />}
              <Field y={signup ? 398 : 336} label="Email" value={email} onChangeText={value => { setEmail(value); clearError('email'); }}
                autoComplete="email" autoCapitalize="none" keyboardType="email-address" invalid={errorField === 'email'}
                returnKeyType="next" autoFocus={!signup} />
              <Field y={signup ? 470 : 412} label="Password" value={password} onChangeText={value => { setPassword(value); clearError('password'); }}
                autoComplete={signup ? 'new-password' : 'current-password'} autoCapitalize="none" invalid={errorField === 'password'}
                returnKeyType="go" onSubmitEditing={submit}
                visible={visible} toggle={() => setVisible(!visible)} />
              {signup ? <At x={34} y={535} w={322} h={24} style={styles.terms}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel="Agree to Terms and Conditions"
                  accessibilityState={{ checked: accepted }} onPress={() => setAccepted(!accepted)}
                  style={styles.terms} hitSlop={8}>
                  <View style={[styles.checkbox, accepted && { backgroundColor: NAVY }]}><Copy color="#FFF" size={13}>{accepted ? '✓' : ''}</Copy></View>
                  <Copy color={NAVY} size={12} face="Inter_500Medium">Agree with</Copy>
                </Pressable>
                <Action onPress={() => setTermsOpen(true)}>Terms & Conditions</Action>
              </At> : <At x={233} y={474} w={123} style={styles.right}>
                <Action onPress={() => { setPassword(''); navigate('forgot'); }}>Forgot Password?</Action>
              </At>}
              {!!(error || notice) && <Caption x={34} w={322} y={signup ? 560 : 490} size={11} color={error ? '#A22E36' : TEAL}>{error || notice}</Caption>}
              <Button x={signup ? 34 : 36} y={signup ? 585 : 519} w={322} label={busy ? 'Please wait…' : (signup ? 'Sign Up' : 'Sign In')} disabled={busy} onPress={submit} />
              <At x={74} y={signup ? 666 : 596} w={247} h={19} style={styles.divider}>
                <View style={styles.dividerLine} /><Copy size={10}>or sign in with</Copy><View style={styles.dividerLine} />
              </At>
              <At x={signup ? 175 : 170} y={signup ? 700 : 641} w={50} h={50}>
                <Pressable style={styles.google} accessibilityRole="button" accessibilityLabel="Sign in with Google"
                  disabled={busy} onPress={continueWithGoogle}>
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
              <Caption y={193} size={12} color={MUTED}>Please enter the code we just sent to email</Caption>
              <Caption y={211} size={12} color={TEAL}>{email.trim()}</Caption>
              <At x={43} y={263} w={305} h={45} style={styles.otp}>
                {Array.from({ length: 6 }, (_, index) => <Pressable key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                  onPress={() => otpRef.current?.focus()} style={styles.otpBox}>
                  <Copy color="#212121" size={24} face="Poppins_700Bold">{code[index] ?? ''}</Copy>
                </Pressable>)}
                <TextInput ref={otpRef} accessibilityLabel="Six-digit verification code" style={styles.otpInput}
                  value={code} onChangeText={value => { setCode(value.replace(/\D/g, '').slice(0, 6)); clearError('code'); }}
                  onSubmitEditing={verifySignup} returnKeyType="go" autoFocus importantForAutofill="yes"
                  keyboardType="number-pad" textContentType="oneTimeCode"
                  autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                  caretHidden selectionColor="transparent" />
              </At>
              <Caption y={321} size={12} color={MUTED}>Didn’t receive code?</Caption>
              <At y={340} style={styles.inline}><Action bold onPress={resendCode}>Resend Code</Action></At>
              {!!(error || notice) && <Caption x={33} w={322} y={360} size={11} color={error ? '#A22E36' : TEAL}>{error || notice}</Caption>}
              <Button x={33} y={383} w={322} label={busy ? 'Please wait…' : 'Verify'} disabled={busy} onPress={verifySignup} />
              <At y={435} style={styles.inline}><Action onPress={() => navigate('signup')}>Edit email</Action></At>
              <At y={468} style={styles.inline}><Action onPress={() => navigate('signin')}>Already have an account? Sign in</Action></At>
            </>}

            {screen === 'forgot' && <>
              <At x={27} y={67} w={36} h={38}>
                <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" hitSlop={6}
                  onPress={() => { setPassword(''); navigate('signin'); }}>
                  <Copy size={25}>‹</Copy>
                </Pressable>
              </At>
              <Caption y={158} size={24} face="Poppins_700Bold" header>Forgot Password</Caption>
              <Caption x={43} w={304} y={196} size={12} color={MUTED}>Enter your account email and we’ll send a six-digit reset code.</Caption>
              <Field y={262} label="Email" value={email} onChangeText={value => { setEmail(value); clearError('email'); }}
                autoComplete="email" autoCapitalize="none" keyboardType="email-address" invalid={errorField === 'email'}
                returnKeyType="send" onSubmitEditing={sendResetCode} autoFocus />
              {!!error && <Caption x={34} w={322} y={330} size={11} color="#A22E36">{error}</Caption>}
              <Button x={34} y={356} w={322} label={busy ? 'Please wait…' : 'Send Reset Code'} disabled={busy} onPress={sendResetCode} />
              <At y={420} style={styles.inline}><Action onPress={() => { setPassword(''); navigate('signin'); }}>Back to sign in</Action></At>
            </>}

            {screen === 'reset' && <>
              <Caption y={158} size={24} face="Poppins_700Bold" header>Reset Code</Caption>
              <Caption y={193} size={12} color={MUTED}>Enter the code we sent to</Caption>
              <Caption y={211} size={12} color={TEAL}>{email.trim()}</Caption>
              <At x={43} y={263} w={305} h={45} style={styles.otp}>
                {Array.from({ length: 6 }, (_, index) => <Pressable key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                  onPress={() => resetOtpRef.current?.focus()} style={styles.otpBox}>
                  <Copy color="#212121" size={24} face="Poppins_700Bold">{resetCode[index] ?? ''}</Copy>
                </Pressable>)}
                <TextInput ref={resetOtpRef} accessibilityLabel="Six-digit password reset code" style={styles.otpInput}
                  value={resetCode} onChangeText={value => { setResetCode(value.replace(/\D/g, '').slice(0, 6)); clearError('code'); }}
                  onSubmitEditing={checkResetCode} returnKeyType="go" autoFocus importantForAutofill="yes"
                  keyboardType="number-pad" textContentType="oneTimeCode"
                  autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                  caretHidden selectionColor="transparent" />
              </At>
              {!!error && <Caption x={33} w={322} y={330} size={11} color="#A22E36">{error}</Caption>}
              <Button x={33} y={356} w={322} label={busy ? 'Please wait…' : 'Continue'} disabled={busy} onPress={checkResetCode} />
              <At y={418} style={styles.inline}><Action onPress={() => navigate('forgot')}>Use a different email</Action></At>
            </>}

            {screen === 'reset-new' && <>
              <Caption y={196} size={24} face="Poppins_700Bold" header>New Password</Caption>
              <Caption x={43} w={304} y={234} size={12} color={MUTED}>Choose a new password for {email.trim()}.</Caption>
              <Field y={300} label="New Password" value={resetPassword} onChangeText={value => { setResetPassword(value); clearError('password'); }}
                autoComplete="new-password" autoCapitalize="none" invalid={errorField === 'password'}
                returnKeyType="go" onSubmitEditing={saveNewPassword} autoFocus
                visible={visible} toggle={() => setVisible(!visible)} />
              {!!error && <Caption x={34} w={322} y={372} size={11} color="#A22E36">{error}</Caption>}
              <Button x={34} y={398} w={322} label={busy ? 'Please wait…' : 'Save Password'} disabled={busy} onPress={saveNewPassword} />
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
  inputBoxInvalid: { borderColor: '#A22E36', borderWidth: 1.5, backgroundColor: '#FFF7F7' },
  input: { flex: 1, height: '100%', paddingHorizontal: 14, paddingVertical: 0, color: NAVY,
    fontFamily: 'Poppins_400Regular', fontSize: 13 },
  eye: { width: 44, height: 36, alignItems: 'center', justifyContent: 'center' },
  right: { alignItems: 'flex-end' },
  terms: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  checkbox: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: NAVY, alignItems: 'center', justifyContent: 'center' },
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
