import PairingLocationPrompt from '../components/dashboard/pairingLocationPrompt';
import FoundPodArt from '../components/dashboard/foundPodArt';
import PairingPowerArt from '../components/dashboard/pairingPowerArt';
import { TextInput, useForeground, useThemeStyles, LinearGradient, StatusBar } from '../components/dashboard/theme';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, ImageBackground, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label, ink } from '../components/dashboard/ui';
import { sharedStyles } from '../components/dashboard/sharedStyles';

const pairingQr = require('../../assets/moldguard/pairing-qr.png');
const scannerBackdrop = require('../../assets/moldguard/microclimate.png');
const podImage = require('../../assets/moldguard/device.png');
const slate = '#627C94';
const maxPairingPasswordLength = 20;
const demoCode = 'MoldGuard_Pod_8F2A';
const networks = ['Home_WIFI_5G', 'LivingRoom_WiFi', 'MoldGuard_Guest', 'Home_WIFI_2.4G'];
const progress = { bluetoothConnected: 'location', connecting: 'confirmed', confirmed: 'found', joining: 'name' };
const titles = {
  method: 'How would you like to connect your MoldGuard Pod?',
  power: 'Power Up & Check the LED', bluetooth: 'Bluetooth', bluetoothConnected: 'Bluetooth',
  qr: 'Scan QR Code', qrHelp: 'Can’t find the QR code?', location: 'Turn on Location',
  connecting: 'Connecting Device', confirmed: 'Connecting Device', found: 'Found it!',
  network: 'Choose Your Network', password: 'Enter Your Network Password',
  joining: 'Pairing your device', name: 'Name Your Device', complete: 'Complete',
};

function Button({ title, onPress, disabled }) {
  const styles = useThemeStyles(baseStyles);
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.button, disabled && styles.disabled]}>
    <Label size={13} weight={700} color="#FFF">{title}</Label>
  </Pressable>;
}

function Link({ title, onPress }) {
  const styles = useThemeStyles(baseStyles);
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}><Label size={11} color="#2779B4">{title}</Label></Pressable>;
}

function Option({ icon, title, description, selected, onPress }) {
  const styles = useThemeStyles(baseStyles);
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} aria-checked={selected} onPress={onPress}
    style={[styles.option, selected && styles.selected]}>
    <Icon name={icon} size={20} />
    <View style={styles.fill}>
      <Label size={13} weight={700}>{title}</Label>
      {!!description && <Label size={11} weight={400} color={slate}>{description}</Label>}
    </View>
    {selected && <Icon name="CheckCircle" size={17} color="#2E7DAD" />}
  </Pressable>;
}

export default function Pairing({ onClose, onComplete }) {
  const styles = useThemeStyles(baseStyles);
  const spinnerColor = useForeground(ink);
  const [history, setHistory] = useState(['method']);
  const [method, setMethod] = useState(null);
  const [bluetooth, setBluetooth] = useState(true);
  const [locationDenied, setLocationDenied] = useState(false);
  const [code, setCode] = useState('');
  const [podCode, setPodCode] = useState(demoCode);
  const [network, setNetwork] = useState('');
  const [manualNetwork, setManualNetwork] = useState(false);
  const [password, setPassword] = useState('');
  const [showNetworkHelp, setShowNetworkHelp] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const step = history[history.length - 1];
  const busy = step === 'connecting' || step === 'joining';

  function go(next) {
    if (next === 'location') setLocationDenied(false);
    setError('');
    setHistory(current => [...current, next]);
  }

  function back() {
    if (history.length === 1) onClose();
    else {
      setError('');
      if (step === 'password') { setPassword(''); setShowPassword(false); }
      setHistory(current => current.slice(0, -1));
    }
  }

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => { back(); return true; });
    return () => subscription.remove();
  }, [history, onClose]);

  useEffect(() => {
    const next = progress[step];
    if (!next) return undefined;
    const timer = setTimeout(() => {
      if (next === 'location') setLocationDenied(false);
      setHistory(current => [...current.slice(0, -1), next]);
    }, step === 'confirmed' ? 650 : 1200);
    return () => clearTimeout(timer);
  }, [step]);

  function useCode(value) {
    const clean = value.trim();
    if (!/^MoldGuard[_ -]Pod[_ -][A-Z0-9]{4,12}$/i.test(clean)) {
      setError('Enter a MoldGuard pod code, such as MoldGuard_Pod_8F2A.');
      return;
    }
    setPodCode(clean);
    go('bluetooth');
  }

  function join() {
    if (password.length > maxPairingPasswordLength) {
      setError('Use no more than ' + maxPairingPasswordLength + ' characters.');
      return;
    }
    if (password.length < 8) {
      setError('Enter a sample password of at least 8 characters.');
      return;
    }
    setPassword('');
    setShowPassword(false);
    go('joining');
  }

  function complete() { onComplete({ name: name.trim() || 'MoldGuard Pod' }); }

  if (step === 'qr') return <ImageBackground source={scannerBackdrop} resizeMode="cover" blurRadius={5}
    style={[sharedStyles.screen, baseStyles.scannerBackground]}>
    <View pointerEvents="none" style={baseStyles.scannerScrim} />
    <StatusBar barStyle="light-content" />
    <SafeAreaView style={sharedStyles.screen}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={styles.back}>
          <Icon name="Back" size={20} color="#9FBCCD" />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={baseStyles.scannerContent}>
        <View style={baseStyles.scannerHeading}>
          <Label size={19} weight={700} color="#FFFFFF" accessibilityRole="header">Scan QR Code</Label>
          <Label size={14} color="#FFFFFF" style={styles.center}>The setup code is usually located on the back of the device.</Label>
        </View>
        <View style={baseStyles.scannerPanel}>
          <View style={baseStyles.scannerFrame}>
            <Image source={pairingQr} style={baseStyles.scannerQr} resizeMode="contain" accessibilityLabel="Sample pod QR code" />
          </View>
          <Pressable accessibilityRole="button" onPress={() => useCode(demoCode)} style={baseStyles.scannerDone}>
            <Label size={14} weight={700} style={baseStyles.scannerDoneLabel}>Done</Label>
          </Pressable>
        </View>
        <Pressable accessibilityRole="button" onPress={() => go('qrHelp')} style={styles.link}>
          <Label size={12} color="#FFFFFF" style={baseStyles.scannerHelp}>Can't find the QR code?</Label>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  </ImageBackground>;

  const gradient = ['bluetooth', 'bluetoothConnected'].includes(step) ? ['#EFF2F6', '#EFF2F6'] : ['method', 'network', 'password', 'name', 'complete'].includes(step)
    ? ['#FFFFFF', '#FFFFFF', '#C7D9E5'] : ['#FFFFFF', '#FFFFFF'];
  return <LinearGradient colors={gradient} style={sharedStyles.screen}>
    <StatusBar barStyle="dark-content" />
    <SafeAreaView style={sharedStyles.screen}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" accessibilityLabel={history.length === 1 ? 'Close pairing' : 'Back'} hitSlop={8}
          onPress={back} style={styles.back}><Icon name="Back" size={20} color={slate} /></Pressable>
      </View>
      <KeyboardAvoidingView style={sharedStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView key={step} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, step === 'power' && styles.powerContent, step === 'found' && styles.foundContent]}>
          <Label size={20} weight={700} accessibilityRole="header" style={styles.center}>{titles[step]}</Label>
          {step === 'method' && <>
            <Label size={12} color={slate} style={styles.center}>Choose how your phone finds your pod before connecting it to Wi-Fi.</Label>
            <View style={styles.options}>
              <Option icon="Wifi" title="Wireless" description="Find a nearby pod and connect it to your Wi-Fi network."
                selected={method === 'wireless'} onPress={() => setMethod('wireless')} />
              <Option icon="QR" title="Scan QR Code" description="Use the pairing code on your MoldGuard Pod."
                selected={method === 'qr'} onPress={() => setMethod('qr')} />
            </View>
            <View style={styles.bottom}><Button title="Next" disabled={!method} onPress={() => go('power')} /></View>
          </>}
          {step === 'power' && <>
            <View style={styles.powerArt}><PairingPowerArt /></View>
            <View style={styles.powerCopy}>
              <Label size={12} color={ink}>Plug in your MoldGuard Pod and wait until the status LED blinks teal and blue.</Label>
              <Label size={12} color={ink}>Tip: Keep your phone close to the MoldGuard Pod throughout the setup process.</Label>
            </View>
            <View style={styles.powerActions}>
              <Button title="Next" onPress={() => go(method === 'qr' ? 'qr' : 'bluetooth')} />
              <Link title="LED not blinking teal and blue?" onPress={() => setError('Check the power cable and wait for the pod to start up.')} />
            </View>
          </>}
          {(step === 'bluetooth' || step === 'bluetoothConnected') && <>
            <View style={styles.bluetoothCard}>
              <View style={styles.bluetoothIcon}><Icon name="Bluetooth" size={32} color="#FFFFFF" /></View>
              <Label size={13} color={slate} style={styles.center}>Connect to your MoldGuard Pod to continue setup.</Label>
              <View style={styles.setting}>
                <Label size={13} weight={700} style={styles.fill}>Bluetooth</Label>
                <Switch accessibilityLabel="Bluetooth preview" value={bluetooth} onValueChange={setBluetooth}
                  disabled={step === 'bluetoothConnected'} trackColor={{ true: '#31B965', false: '#CBD9E5' }} thumbColor="#FFF" />
              </View>
            </View>
            {bluetooth && <>
              <Label size={12} color={slate} weight={600}>{step === 'bluetoothConnected' ? 'My Devices' : 'Nearby Devices'}</Label>
              <Option icon="Bluetooth" title={podCode}
                description={step === 'bluetoothConnected' ? 'Connected' : 'Tap to connect'}
                selected={step === 'bluetoothConnected'}
                onPress={() => { if (step === 'bluetooth') go(method === 'qr' ? 'bluetoothConnected' : 'location'); }} />
            </>}
          </>}
          {step === 'location' && <>
            <View style={styles.symbol}><Icon name="Location" size={52} color={ink} /></View>
            <Label size={15} weight={700} style={styles.center}>Allow your location</Label>
            <Button title={locationDenied ? 'Try again' : 'Continue'} onPress={() => setLocationDenied(false)} />
            {locationDenied && <Link title="Continue without location" onPress={() => go('connecting')} />}
          </>}
          {step === 'qrHelp' && <>
            <View style={styles.scanWindow}><Image source={pairingQr} style={styles.qrArtwork} resizeMode="contain" accessibilityLabel="Sample pod QR code" /></View>
            <Label size={13} weight={700}>Check these places first</Label>
            <Label size={12} color={slate}>Look for the setup code on the back or underside of the pod, on the box, or on the setup card.</Label>
            <TextInput value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false}
              placeholder="Enter pod code" accessibilityLabel="Pod pairing code" style={styles.input} onSubmitEditing={() => useCode(code)} />
            <Link title="Use entered code" onPress={() => useCode(code)} />
            <Button title="Back to QR setup" onPress={back} />
            <Link title="Use Wireless instead" onPress={() => {
              setMethod('wireless'); setError(''); setHistory(['method', 'power', 'bluetooth']);
            }} />
          </>}
          {busy && <>
            <Label size={12} color={slate} style={styles.center}>{step === 'joining' ? podCode : 'Please do not close the app.'}</Label>
            <View style={styles.busy}><ActivityIndicator size="large" color={spinnerColor} /></View>
            <Label size={12} color={slate} style={styles.center}>Please wait…</Label>
          </>}
          {step === 'confirmed' && <>
            <View style={styles.busy}><Icon name="CheckCircle" size={68} color="#3D9F50" /></View>
            <Label size={12} color={slate} style={styles.center}>Confirmed. Please wait.</Label>
          </>}
          {step === 'found' && <>
            <Label size={12} color={slate} style={styles.center}>Continue to set up your device.</Label>
            <View style={styles.foundArt}><FoundPodArt color={spinnerColor} /></View>
            <Label size={13} weight={600} style={styles.center}>{podCode}</Label>
            <View style={styles.foundActions}>
              <Button title="ADD THIS DEVICE" onPress={() => go('network')} />
              <Label size={11} color={slate} style={styles.center}>By proceeding, you’ll need to choose a Wi-Fi network for the pod to connect to.</Label>
              <Link title={showNetworkHelp ? 'Show less' : 'Learn more'} onPress={() => setShowNetworkHelp(value => !value)} />
              {showNetworkHelp && <Label size={11} color={slate} style={styles.center}>Choose your network on the next screen. You can add it manually if it doesn’t appear in the list.</Label>}
            </View>
          </>}
          {step === 'network' && <>
            <Label size={12} color={slate} style={styles.center}>Select a network for your pod from the demo list.</Label>
            {networks.map(item => <Option key={item} icon="Wifi" title={item} selected={network === item && !manualNetwork}
              onPress={() => { setNetwork(item); setManualNetwork(false); }} />)}
            <Link title="Add network manually" onPress={() => { setManualNetwork(true); setNetwork(''); }} />
            {manualNetwork && <TextInput value={network} onChangeText={setNetwork} placeholder="Network name" accessibilityLabel="Network name" style={styles.input} />}
            <View style={styles.bottom}><Button title="Next" disabled={!network.trim()} onPress={() => go('password')} /></View>
          </>}
          {step === 'password' && <>
            <Label size={12} color={slate} style={styles.center}>Use a sample password with 8 to 20 characters.</Label>
            <View style={styles.setting}><Label size={12} weight={600} style={styles.fill}>{network.trim()}</Label>
              <Link title="Reselect" onPress={back} /></View>
            <View style={styles.setting}>
              <TextInput value={password} onChangeText={setPassword} accessibilityLabel="Sample network password"
                placeholder="Password" maxLength={maxPairingPasswordLength} secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} style={[styles.input, styles.fill]} />
              <Pressable accessibilityRole="button" accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                onPress={() => setShowPassword(!showPassword)}><Icon name="Eye" size={20} /></Pressable>
            </View>
            <View style={styles.bottom}><Button title="Next" onPress={join} /></View>
          </>}
          {step === 'name' && <>
            <Label size={12} color={slate} style={styles.center}>You can always change the name in Device Settings.</Label>
            <TextInput value={name} onChangeText={setName} maxLength={40} placeholder="MoldGuard Pod"
              accessibilityLabel="Device name" style={styles.input} />
            <View style={styles.bottom}>
              <Button title="Next" disabled={!name.trim()} onPress={() => go('complete')} />
              <Link title="Skip for now" onPress={() => go('complete')} />
            </View>
          </>}
          {step === 'complete' && <>
            <Label size={12} color={slate} style={styles.center}>Your demo pod is ready to appear in My Devices.</Label>
            <View style={styles.completeArt}>
              <Image source={podImage} style={styles.hero} resizeMode="contain" accessible={false} />
              <View style={styles.completeBadge}><Icon name="CheckCircle" size={30} color="#FFF" /></View>
            </View>
            <View style={styles.bottom}><Button title="Continue" onPress={complete} /></View>
          </>}
          {!!error && <Label size={11} color="#B64B53" accessibilityLiveRegion="polite" style={styles.center}>{error}</Label>}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
    {step === 'location' && !locationDenied && <PairingLocationPrompt
      onAllow={() => go('connecting')} onDeny={() => setLocationDenied(true)} />}
  </LinearGradient>;
}

const baseStyles = StyleSheet.create({
  fill: { flex: 1 },
  toolbar: { width: '100%', maxWidth: 520, alignSelf: 'center', paddingHorizontal: 12 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { flexGrow: 1, width: '100%', maxWidth: 470, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 18, gap: 14 },
  center: { textAlign: 'center' },
  options: { gap: 9, marginTop: 7 },
  option: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, borderRadius: 11, borderWidth: 1, borderColor: '#E0E8F0', backgroundColor: '#FFF' },
  selected: { borderColor: '#5896C4', backgroundColor: '#E5F2FC' },
  button: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 24, backgroundColor: ink, paddingHorizontal: 10 },
  disabled: { opacity: 0.5 },
  link: { alignItems: 'center', paddingVertical: 5, paddingHorizontal: 3 },
  bottom: { marginTop: 'auto', gap: 6, paddingTop: 10 },
  hero: { alignSelf: 'center', width: 211, height: 211, marginVertical: 4 },
  symbol: { width: 92, height: 92, alignSelf: 'center', borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#E6F2FB', marginVertical: 12 },
  setting: { flexDirection: 'row', alignItems: 'center', gap: 9, borderRadius: 10, paddingHorizontal: 11, paddingVertical: 6, backgroundColor: '#F5F8FB' },
  input: { minHeight: 44, paddingHorizontal: 10, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: '#B9C9D7', color: ink, fontFamily: 'Poppins_500Medium' },
  scannerBackground: { backgroundColor: '#393A36' },
  scannerContent: { flexGrow: 1, width: '100%', maxWidth: 470, alignSelf: 'center', paddingHorizontal: 14,
    paddingTop: 37, paddingBottom: 28 },
  scannerScrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(19, 23, 25, 0.52)' },
  scannerHeading: { alignItems: 'center', gap: 7, paddingHorizontal: 20, marginBottom: 29 },
  scannerPanel: { alignItems: 'center', backgroundColor: 'rgba(196, 190, 185, 0.42)',
    paddingHorizontal: 20, paddingTop: 62, paddingBottom: 27, gap: 44 },
  scannerFrame: { width: '100%', maxWidth: 294, aspectRatio: 1.04, borderRadius: 19,
    backgroundColor: '#FFFFFF', borderWidth: 4, borderColor: '#2A9706', alignItems: 'center', justifyContent: 'center' },
  scannerQr: { width: '86%', height: '86%' },
  scannerDone: { width: 190, minHeight: 40, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  scannerDoneLabel: { color: '#2F4157' },
  scannerHelp: { textDecorationLine: 'underline' },
  foundContent: { paddingTop: 38, gap: 8 },
  foundArt: { width: '100%', maxWidth: 214, height: 230, alignSelf: 'center', marginTop: 35, marginBottom: 8 },
  foundActions: { width: '86%', alignSelf: 'center', gap: 10, marginTop: 22 },
  powerContent: { paddingTop: 56 },
  powerArt: { width: '100%', aspectRatio: 694 / 366, marginTop: 18 },
  powerCopy: { gap: 6, marginTop: 22 },
  powerActions: { width: '92%', alignSelf: 'center', marginTop: 6 },
  bluetoothCard: { padding: 14, gap: 12, borderRadius: 20, backgroundColor: '#FFFFFF' },
  bluetoothIcon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 15,
    backgroundColor: '#1688DB', alignItems: 'center', justifyContent: 'center' },
  qrArtwork: { width: '92%', height: '92%', backgroundColor: '#FFF' },
  scanWindow: { width: 184, height: 184, borderColor: '#479956', borderWidth: 2, backgroundColor: '#F5F8FB', borderRadius: 16,
    alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  busy: { minHeight: 190, alignItems: 'center', justifyContent: 'center' },
  completeArt: { alignSelf: 'center' },
  completeBadge: { position: 'absolute', bottom: 22, right: 21, borderRadius: 25, backgroundColor: ink, padding: 7 },
});
