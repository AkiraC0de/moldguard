import MainTabs from './src/navigation/MainTabs';
import LegalDocument from './src/screens/legalDocument';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo, ActivityIndicator, Alert, Animated, BackHandler, Image, KeyboardAvoidingView, Modal,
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
import { consumeGoogleRedirect, startGoogleSignIn } from './src/lib/google';

const NAVY = '#2F4156';
const BLUE = '#456B80';
const MUTED = '#4E6B82';
const TEAL = '#26A69A';
const LINK = '#0F766E';
const ERROR = '#A22E36';
const INTRO_KEY = 'moldguard.intro.complete';
const AUTH_MAX_WIDTH = 420;
const DEVICE = require('./assets/moldguard/device.png');
const slides = [
  { title: 'MOLDGUARD', description: 'Monitor. Protect. Prevent.' },
  { title: 'Device Control', description: 'Preview device controls and see how remote pod management will work.', photo: require('./assets/moldguard/device-control.png'), icon: '📱' },
  { title: 'Smart Microclimate Sensing', description: 'See humidity, temperature, and calculated surface dew points from a sample feed.', photo: require('./assets/moldguard/microclimate.png'), icon: '🌍', tall: true },
  { title: 'Predictive Trend Reports', description: 'Preview trend reports for humidity, dew points, and dehumidifier runtime.', photo: require('./assets/moldguard/trends.png'), icon: '🔍' },
  { title: 'Protection Preview', description: 'Preview how MoldGuard could automate dehumidification when risk levels rise.', photo: require('./assets/moldguard/protection.png'), icon: '🛡️' },
];

function Copy({ children, size = 12, color = BLUE, face = 'Poppins_500Medium', style, ...props }) {
  return <Text {...props} style={[{ color, fontFamily: face, fontSize: size, includeFontPadding: false }, style]}>{children}</Text>;
}

function Button({ label, busyLabel, onPress, secondary, intro, disabled, busy, style }) {
  const active = !disabled;
  const text = busy && busyLabel ? busyLabel : label;
  return <Pressable accessibilityRole="button" accessibilityLabel={busy ? `${label}, please wait` : label}
    accessibilityState={{ disabled: !!disabled, busy: !!busy }} aria-busy={busy || undefined}
    disabled={disabled} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [styles.button, secondary && styles.buttonSecondary, intro && styles.buttonIntro,
      !active && styles.buttonDisabled, pressed && active && styles.buttonPressed, style]}>
    {busy && <ActivityIndicator size="small" color={secondary ? NAVY : '#FFF'} style={styles.buttonSpinner} />}
    <Copy size={15} color={secondary ? NAVY : '#FFF'} face={secondary ? 'Poppins_600SemiBold' : 'Poppins_700Bold'}>{text}</Copy>
  </Pressable>;
}

function Action({ children, onPress, bold, color = LINK, disabled }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled: !!disabled }} disabled={disabled}
    hitSlop={8} onPress={onPress} style={({ pressed }) => [styles.action, pressed && !disabled && styles.actionPressed]}>
    <Copy color={color} size={13} face={bold ? 'Poppins_700Bold' : 'Poppins_500Medium'} style={styles.underline}>{children}</Copy>
  </Pressable>;
}

function FormBanner({ children, tone = 'error' }) {
  if (!children) return null;
  return <View accessibilityRole={tone === 'error' ? 'alert' : undefined} accessibilityLiveRegion="polite"
    style={[styles.banner, tone === 'notice' && styles.noticeBanner]}>
    <Copy size={12} color={tone === 'error' ? ERROR : LINK} style={styles.bannerText}>{children}</Copy>
  </View>;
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

function Field({ label, error, visible, toggle, invalid, inputRef, style, ...input }) {
  return <View style={[styles.field, style]}>
    <Copy size={12} face="Poppins_600SemiBold" color={NAVY} style={styles.label}>{label}</Copy>
    <View style={[styles.inputBox, invalid && styles.inputBoxInvalid]}>
      <TextInput {...input} ref={inputRef} accessibilityLabel={label} aria-invalid={invalid || undefined}
        style={styles.input} autoCorrect={false} placeholderTextColor="#73879A" selectionColor={TEAL}
        secureTextEntry={toggle ? !visible : undefined} />
      {toggle && <Pressable hitSlop={2} accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        onPress={toggle} style={styles.eye}><PasswordIcon visible={visible} /></Pressable>}
    </View>
    <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={error ? 'alert' : undefined}>
      {!!error && <Copy size={12} color={ERROR}>{error}</Copy>}
    </View>
  </View>;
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
  const { height } = useWindowDimensions();
  const introHeight = Math.min(340, Math.max(190, Math.round(height * 0.38)));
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
  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetToken, setResetToken] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [leavingIntro, setLeavingIntro] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const signup = screen === 'signup';
  const page = slides[slide];
  const last = slide === slides.length - 1;
  const formError = error && !errorField ? error : '';

  function navigate(next) {
    setError('');
    setErrorField(null);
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

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReducedMotion(value); }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      if (active) setReducedMotion(value);
    });
    return () => { active = false; subscription?.remove?.(); };
  }, []);

  // Screen readers on iOS do not announce live regions, so surface form messages explicitly.
  useEffect(() => {
    const message = error || notice;
    if (!message || Platform.OS !== 'ios') return;
    AccessibilityInfo.announceForAccessibility(message);
  }, [error, notice]);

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

  function fail(field, message, ref) {
    setError(message);
    setErrorField(field);
    ref?.current?.focus();
  }

  async function submit() {
    if (busy) return;
    if (signup && !name.trim()) { fail('name', 'Enter your name.', nameRef); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { fail('email', 'Enter a valid email address.', emailRef); return; }
    if (signup ? password.length < 8 : !password) {
      fail('password', signup ? 'Use at least 8 characters.' : 'Enter your password.', passwordRef);
      return;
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
    if (!/^\d{6}$/.test(code)) { fail('code', 'Enter the six-digit code from your email.', otpRef); return; }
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
    setErrorField(null);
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { fail('email', 'Enter a valid email address.', emailRef); return; }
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
    if (!/^\d{6}$/.test(resetCode)) { fail('code', 'Enter the six-digit code from your email.', resetOtpRef); return; }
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
    if (resetPassword.length < 8) { fail('password', 'Use at least 8 characters.', passwordRef); return; }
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
    setErrorField(null);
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
      <Image source={DEVICE} resizeMode="contain" style={styles.splashDevice} accessible={false} />
      <View style={styles.wordmark} accessibilityLabel="MoldGuard">
        {'MOLDGUARD'.split('').map((letter, index) => {
          const offset = index - 4;
          return <Copy key={index} color={NAVY} size={18} face="Poppins_700Bold"
            style={{ transform: [{ translateY: -0.9 * offset * offset }, { rotate: `${-offset * 8}deg` }] }}>{letter}</Copy>;
        })}
      </View>
    </LinearGradient>
  </View>;

  return <SafeAreaView style={styles.page} edges={['top', 'bottom', 'left', 'right']}>
    <StatusBar hidden={false} barStyle="dark-content" />
    <KeyboardAvoidingView style={styles.page} behavior={Platform.select({ ios: 'padding', android: 'height' })}>
      <ScrollView key={screen} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.authScroll}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        showsVerticalScrollIndicator={false} bounces={false}>
        <View style={styles.authColumn}>
          {screen === 'intro' && <View ref={introRef} style={styles.intro} {...introSwipe.panHandlers}>
            <View style={[styles.introMedia, page.photo && styles.introPhotoFrame, { height: introHeight }]}>
              {page.photo
                ? <Image source={page.photo} style={styles.introPhoto} resizeMode="cover" accessible={false} />
                : <Image source={DEVICE} style={styles.introDevice} resizeMode="contain" accessible={false} />}
              {!!page.icon && <View style={styles.iconBadge} pointerEvents="none"><Text style={styles.iconEmoji}>{page.icon}</Text></View>}
            </View>
            <View style={styles.introCopy}>
              <Copy size={22} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>{page.title}</Copy>
              <Copy size={14} color={MUTED} face={page.photo ? 'Poppins_500Medium' : 'Poppins_400Regular'}
                style={[styles.centerText, styles.introDescription]}>{page.description}</Copy>
              <Copy size={11} color={MUTED} style={[styles.centerText, styles.previewNote]}>
                Preview build — device controls, sensor readings, and alerts are simulated.
              </Copy>
            </View>
            <View style={styles.dots}>
              {slides.map((item, index) => <Pressable key={item.title} onPress={() => setSlide(index)}
                hitSlop={4} accessibilityRole="button" accessibilityLabel={'Slide ' + (index + 1)}
                accessibilityState={{ selected: index === slide }} style={styles.dotTarget}>
                <View style={[styles.dot, index === slide && styles.dotActive]} />
              </Pressable>)}
            </View>
            <View style={styles.introActions}>
              {slide > 0 && !last && <Button intro secondary label="Previous"
                style={styles.introButton} onPress={() => setSlide(slide - 1)} />}
              <Button intro label={last ? 'Sign In' : 'Next'} onPress={advanceIntro} disabled={leavingIntro} busy={leavingIntro}
                style={styles.introButton} />
            </View>
          </View>}

          {(screen === 'signin' || signup) && <>
            {signup && <View style={styles.topBar}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" hitSlop={8}
                onPress={() => { setPassword(''); navigate('signin'); }} style={styles.backButton}>
                <Copy size={26} color={NAVY}>‹</Copy>
              </Pressable>
            </View>}
            <View style={styles.authHero}><Image source={DEVICE} style={styles.authHeroImage} resizeMode="contain" accessible={false} /></View>
            <View style={styles.authHeader}>
              <Copy size={26} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>{signup ? 'Create Account' : 'Sign In'}</Copy>
              <Copy size={14} color={MUTED} style={styles.centerText}>
                {signup ? 'Fill your information below or register with your social account.' : 'Hi! Welcome Back, you’ve been missed.'}
              </Copy>
            </View>
            <View style={styles.form}>
              {signup && <Field label="Name" value={name} inputRef={nameRef} autoComplete="name" returnKeyType="next"
                invalid={errorField === 'name'} error={errorField === 'name' ? error : ''} autoFocus
                onChangeText={value => { setName(value); clearError('name'); }}
                onSubmitEditing={() => emailRef.current?.focus()} />}
              <Field label="Email" value={email} inputRef={emailRef} autoComplete="email" autoCapitalize="none" keyboardType="email-address"
                returnKeyType="next" autoFocus={!signup} invalid={errorField === 'email'} error={errorField === 'email' ? error : ''}
                onChangeText={value => { setEmail(value); clearError('email'); }}
                onSubmitEditing={() => passwordRef.current?.focus()} />
              <Field label="Password" value={password} inputRef={passwordRef} autoComplete={signup ? 'new-password' : 'current-password'}
                autoCapitalize="none" returnKeyType="go" onSubmitEditing={submit} invalid={errorField === 'password'}
                error={errorField === 'password' ? error : ''} onChangeText={value => { setPassword(value); clearError('password'); }}
                visible={visible} toggle={() => setVisible(!visible)} />
              {signup ? <View style={styles.termsBlock}>
                <View style={styles.termsRow}>
                  <Pressable accessibilityRole="checkbox" accessibilityLabel="Agree to Terms and Conditions"
                    accessibilityState={{ checked: accepted }} onPress={() => { setAccepted(!accepted); clearError('terms'); }}
                    hitSlop={4} style={styles.termsCheck}>
                    <View style={[styles.checkbox, accepted && styles.checkboxChecked]}>{accepted && <Copy color="#FFF" size={13}>✓</Copy>}</View>
                    <Copy color={NAVY} size={13} face="Inter_500Medium">Agree with</Copy>
                  </Pressable>
                  <Action onPress={() => setTermsOpen(true)}>Terms & Conditions</Action>
                </View>
                <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={errorField === 'terms' ? 'alert' : undefined}>
                  {errorField === 'terms' && <Copy size={12} color={ERROR}>{error}</Copy>}
                </View>
              </View> : <View style={styles.forgotRow}>
                <Action onPress={() => { setPassword(''); navigate('forgot'); }}>Forgot Password?</Action>
              </View>}
              <FormBanner>{formError}</FormBanner>
              <FormBanner tone="notice">{notice}</FormBanner>
              <Button label={signup ? 'Sign Up' : 'Sign In'} busyLabel="Please wait…" disabled={busy} busy={busy} onPress={submit} />
              <View style={styles.divider}>
                <View style={styles.dividerLine} /><Copy size={12} color={MUTED}>or sign in with</Copy><View style={styles.dividerLine} />
              </View>
              <View style={styles.googleRow}>
                <Pressable style={({ pressed }) => [styles.google, busy && styles.buttonDisabled, pressed && !busy && styles.buttonPressed]}
                  accessibilityRole="button" accessibilityLabel="Sign in with Google" accessibilityState={{ disabled: busy, busy }}
                  disabled={busy} onPress={continueWithGoogle}>
                  <GoogleMark />
                </Pressable>
              </View>
              <View style={styles.inline}>
                <Copy size={13} color={MUTED}>{signup ? 'Already have an account? ' : 'Don’t have an account? '}</Copy>
                <Action bold onPress={() => { setPassword(''); navigate(signup ? 'signin' : 'signup'); }}>
                  {signup ? 'Sign In' : 'Sign Up'}
                </Action>
              </View>
            </View>
          </>}

          {screen === 'verify' && <>
            <View style={styles.authHeader}>
              <Copy size={26} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>Verify Code</Copy>
              <Copy size={14} color={MUTED} style={styles.centerText}>Please enter the code we just sent to email</Copy>
              <Copy size={14} color={LINK} style={styles.centerText}>{email.trim()}</Copy>
            </View>
            <View style={styles.otpRow}>
              {Array.from({ length: 6 }, (_, index) => <Pressable key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                onPress={() => otpRef.current?.focus()} style={[styles.otpBox, errorField === 'code' && styles.inputBoxInvalid]}>
                <Copy color="#212121" size={24} face="Poppins_700Bold">{code[index] ?? ''}</Copy>
              </Pressable>)}
              <TextInput ref={otpRef} accessibilityLabel="Six-digit verification code" style={styles.otpInput}
                value={code} onChangeText={value => { setCode(value.replace(/\D/g, '').slice(0, 6)); clearError('code'); }}
                onSubmitEditing={verifySignup} returnKeyType="go" autoFocus importantForAutofill="yes"
                keyboardType="number-pad" textContentType="oneTimeCode" aria-invalid={errorField === 'code' || undefined}
                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                caretHidden selectionColor="transparent" />
            </View>
            <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={errorField === 'code' ? 'alert' : undefined}>
              {errorField === 'code' && <Copy size={12} color={ERROR} style={styles.centerText}>{error}</Copy>}
            </View>
            <Copy size={13} color={MUTED} style={[styles.centerText, styles.otpPrompt]}>Didn’t receive code?</Copy>
            <View style={styles.inline}><Action bold onPress={resendCode} disabled={busy}>Resend Code</Action></View>
            <FormBanner>{formError}</FormBanner>
            <FormBanner tone="notice">{notice}</FormBanner>
            <Button label="Verify" busyLabel="Please wait…" disabled={busy} busy={busy} onPress={verifySignup} style={styles.spaced} />
            <View style={styles.inline}><Action onPress={() => navigate('signup')}>Edit email</Action></View>
            <View style={styles.inline}><Action onPress={() => navigate('signin')}>Already have an account? Sign in</Action></View>
          </>}

          {screen === 'forgot' && <>
            <View style={styles.topBar}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back to sign in" hitSlop={8}
                onPress={() => { setPassword(''); navigate('signin'); }} style={styles.backButton}>
                <Copy size={26} color={NAVY}>‹</Copy>
              </Pressable>
            </View>
            <View style={styles.authHeader}>
              <Copy size={26} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>Forgot Password</Copy>
              <Copy size={14} color={MUTED} style={styles.centerText}>Enter your account email and we’ll send a six-digit reset code.</Copy>
            </View>
            <View style={styles.form}>
              <Field label="Email" value={email} inputRef={emailRef} autoComplete="email" autoCapitalize="none" keyboardType="email-address"
                returnKeyType="send" onSubmitEditing={sendResetCode} autoFocus invalid={errorField === 'email'}
                error={errorField === 'email' ? error : ''} onChangeText={value => { setEmail(value); clearError('email'); }} />
              <FormBanner>{formError}</FormBanner>
              <Button label="Send Reset Code" busyLabel="Please wait…" disabled={busy} busy={busy} onPress={sendResetCode} />
              <View style={styles.inline}><Action onPress={() => { setPassword(''); navigate('signin'); }}>Back to sign in</Action></View>
            </View>
          </>}

          {screen === 'reset' && <>
            <View style={styles.authHeader}>
              <Copy size={26} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>Reset Code</Copy>
              <Copy size={14} color={MUTED} style={styles.centerText}>Enter the code we sent to</Copy>
              <Copy size={14} color={LINK} style={styles.centerText}>{email.trim()}</Copy>
            </View>
            <View style={styles.otpRow}>
              {Array.from({ length: 6 }, (_, index) => <Pressable key={index} accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
                onPress={() => resetOtpRef.current?.focus()} style={[styles.otpBox, errorField === 'code' && styles.inputBoxInvalid]}>
                <Copy color="#212121" size={24} face="Poppins_700Bold">{resetCode[index] ?? ''}</Copy>
              </Pressable>)}
              <TextInput ref={resetOtpRef} accessibilityLabel="Six-digit password reset code" style={styles.otpInput}
                value={resetCode} onChangeText={value => { setResetCode(value.replace(/\D/g, '').slice(0, 6)); clearError('code'); }}
                onSubmitEditing={checkResetCode} returnKeyType="go" autoFocus importantForAutofill="yes"
                keyboardType="number-pad" textContentType="oneTimeCode" aria-invalid={errorField === 'code' || undefined}
                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                caretHidden selectionColor="transparent" />
            </View>
            <View style={styles.errorSlot} accessibilityLiveRegion="polite" accessibilityRole={errorField === 'code' ? 'alert' : undefined}>
              {errorField === 'code' && <Copy size={12} color={ERROR} style={styles.centerText}>{error}</Copy>}
            </View>
            <FormBanner>{formError}</FormBanner>
            <Button label="Continue" busyLabel="Please wait…" disabled={busy} busy={busy} onPress={checkResetCode} style={styles.spaced} />
            <View style={styles.inline}><Action onPress={() => navigate('forgot')}>Use a different email</Action></View>
          </>}

          {screen === 'reset-new' && <>
            <View style={styles.authHeader}>
              <Copy size={26} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>New Password</Copy>
              <Copy size={14} color={MUTED} style={styles.centerText}>Choose a new password for {email.trim()}.</Copy>
            </View>
            <View style={styles.form}>
              <Field label="New Password" value={resetPassword} inputRef={passwordRef} autoComplete="new-password" autoCapitalize="none"
                returnKeyType="go" onSubmitEditing={saveNewPassword} autoFocus invalid={errorField === 'password'}
                error={errorField === 'password' ? error : ''} onChangeText={value => { setResetPassword(value); clearError('password'); }}
                visible={visible} toggle={() => setVisible(!visible)} />
              <FormBanner>{formError}</FormBanner>
              <Button label="Save Password" busyLabel="Please wait…" disabled={busy} busy={busy} onPress={saveNewPassword} />
            </View>
          </>}

          {screen === 'verified' && <View style={styles.verified}>
            <Copy size={26} color={NAVY} face="Poppins_700Bold" accessibilityRole="header" style={styles.centerText}>Successfully Verified!</Copy>
            <VerificationMark />
          </View>}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
    {signup && termsOpen && <Modal animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={() => setTermsOpen(false)}>
      <LegalDocument document="terms" onBack={() => setTermsOpen(false)} />
    </Modal>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#FFF' },
  authScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 20 },
  authColumn: { width: '100%', maxWidth: AUTH_MAX_WIDTH, alignSelf: 'center' },
  splash: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  splashDevice: { width: 119, height: 102 },
  wordmark: { flexDirection: 'row', gap: 3 },
  centerText: { textAlign: 'center' },
  spaced: { marginTop: 8 },
  label: { marginBottom: 6 },
  field: { width: '100%' },
  inputBox: { minHeight: 48, flexDirection: 'row', alignItems: 'center', borderRadius: 12,
    backgroundColor: '#F7FAFC', borderColor: '#C9D6E1', borderWidth: 1 },
  inputBoxInvalid: { borderColor: ERROR, borderWidth: 1.5, backgroundColor: '#FFF7F7' },
  input: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, color: NAVY,
    fontFamily: 'Poppins_400Regular', fontSize: 16 },
  eye: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 2 },
  errorSlot: { minHeight: 18, justifyContent: 'center', paddingTop: 2 },
  button: { minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 18, paddingVertical: 10, backgroundColor: NAVY },
  buttonSecondary: { backgroundColor: '#F0F4F7', borderWidth: 1, borderColor: '#C9D6E1' },
  buttonIntro: { borderRadius: 10 },
  buttonDisabled: { opacity: 0.55 },
  buttonPressed: { opacity: 0.78 },
  buttonSpinner: { marginRight: 8 },
  action: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 2 },
  actionPressed: { opacity: 0.65 },
  underline: { textDecorationLine: 'underline' },
  banner: { borderRadius: 10, backgroundColor: '#FDF1F2', borderWidth: 1, borderColor: '#E8C3C6',
    paddingHorizontal: 12, paddingVertical: 9 },
  noticeBanner: { backgroundColor: '#EEF8F6', borderColor: '#BFE3DC' },
  bannerText: { lineHeight: 18 },
  topBar: { minHeight: 44, justifyContent: 'center', marginBottom: 2 },
  backButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  authHero: { width: 104, height: 104, alignSelf: 'center', marginVertical: 4 },
  authHeroImage: { width: '100%', height: '100%' },
  authHeader: { alignItems: 'center', gap: 5, marginBottom: 16 },
  form: { width: '100%', gap: 6 },
  forgotRow: { alignItems: 'flex-end', marginTop: -4 },
  termsBlock: { marginTop: -2 },
  termsRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  termsCheck: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 2 },
  checkbox: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: NAVY, alignItems: 'center', justifyContent: 'center' },
  checkboxChecked: { backgroundColor: NAVY },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 2 },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: '#8294A7' },
  googleRow: { alignItems: 'center', justifyContent: 'center' },
  google: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26, backgroundColor: '#FFF',
    borderWidth: 1, borderColor: '#DCE5EC', elevation: 2, shadowColor: NAVY, shadowOpacity: 0.14, shadowRadius: 2, shadowOffset: { width: 0, height: 2 } },
  inline: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 2 },
  otpRow: { alignSelf: 'center', width: '100%', maxWidth: 340, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  otpBox: { flex: 1, maxWidth: 50, minHeight: 52, borderRadius: 10, backgroundColor: '#F7FAFC',
    alignItems: 'center', justifyContent: 'center', borderColor: '#DCE2E7', borderWidth: 1 },
  // Keep one real input for keyboard/autofill, but never let it paint a second
  // value beside the six visual code cells (RN Web can ignore transparent text
  // when an input is stretched with absoluteFillObject).
  otpInput: { position: 'absolute', left: 0, top: 0, width: 1, height: 1, opacity: 0,
    color: 'transparent', backgroundColor: 'transparent', borderWidth: 0, padding: 0, margin: 0,
    outlineStyle: 'none' },
  otpPrompt: { marginTop: 8 },
  intro: { width: '100%', alignSelf: 'center' },
  introMedia: { width: '100%', backgroundColor: '#F1F6FA', borderRadius: 20, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center' },
  introPhotoFrame: { backgroundColor: '#EAF1F6' },
  introPhoto: { width: '100%', height: '100%' },
  introDevice: { width: '58%', height: '82%', maxWidth: 220, maxHeight: 220 },
  iconBadge: { position: 'absolute', left: 12, bottom: 12, width: 46, height: 46, borderRadius: 23,
    backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' },
  iconEmoji: { fontSize: 24, lineHeight: 30 },
  introCopy: { gap: 6, marginTop: 18 },
  introDescription: { lineHeight: 21, paddingHorizontal: 6 },
  previewNote: { marginTop: 8, lineHeight: 16, paddingHorizontal: 10 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 4 },
  dotTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#D5E1EA' },
  dotActive: { backgroundColor: NAVY },
  introActions: { flexDirection: 'row', gap: 10, marginTop: 2 },
  introButton: { flex: 1 },
  mark: { width: 104, height: 104, borderRadius: 52, backgroundColor: '#55D300', alignItems: 'center', justifyContent: 'center' },
  verified: { alignItems: 'center', gap: 24, paddingVertical: 48 },
});
