import { useThemeStyles, useTheme, LinearGradient, StatusBar } from '../components/dashboard/theme';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, BackHandler, Image, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon, Label, ink, muted } from '../components/dashboard/ui';
import AlertSettings from '../components/dashboard/alertSettings';
import { PreviewNotice } from '../components/dashboard/dailyAnalytics';
import { sharedStyles } from '../components/dashboard/sharedStyles';

const pod = require('../../assets/moldguard/home-pod.png');
const podOff = require('../../assets/moldguard/home-pod-off.png');

const wifiLevels = {
  1: { color: '#C93535', label: 'Weak' },
  2: { color: '#D29A00', label: 'Fair' },
  3: { color: '#279847', label: 'Good' },
};
const wifiArcs = ['M9 15a5 5 0 0 1 6 0', 'M5.5 11.5a10 10 0 0 1 13 0', 'M2 8a15 15 0 0 1 20 0'];

function WifiIcon({ signal }) {
  const { color } = wifiLevels[signal];
  return <Svg width={24} height={24} viewBox="0 0 24 24">
    {wifiArcs.map((arc, index) => <Path key={arc} d={arc} fill="none"
      stroke={index < signal ? color : '#D6E0E6'} strokeWidth={2} strokeLinecap="round" />)}
    <Circle cx={12} cy={19} r={1.4} fill={color} />
  </Svg>;
}

function Gauge({ title, value, colors }) {
  const { dark } = useTheme();
  const styles = useThemeStyles(baseStyles);
  const available = Number.isFinite(value);
  return <View style={styles.gaugeGroup} accessible accessibilityLabel={title + (available ? ": " + value + "%" : ": waiting for data")}>
    <View style={styles.gaugeTrack}>
      {available && <LinearGradient preserveColors colors={colors} style={[styles.gaugeFill, { height: `${value}%` }]}>
        <Label size={10} color={dark ? '#FFF' : ink} weight={600}>{value}%</Label>
      </LinearGradient>}
      {!available && <Label size={12} style={styles.gaugePlaceholder}>—</Label>}
    </View>
    <Label size={10}>{title}</Label>
  </View>;
}

const trackWidth = 208;
const knobWidth = 62;
const travel = trackWidth - knobWidth;

function PodPowerSlider({ on, name, onToggle }) {
  const styles = useThemeStyles(baseStyles);
  const drag = useRef(new Animated.Value(0)).current;
  const direction = on ? -1 : 1;
  const gesture = useMemo(() => {
    const reset = () => Animated.spring(drag, { toValue: 0, useNativeDriver: false }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => direction * dx > 8 && Math.abs(dx) > Math.abs(dy),
      onPanResponderGrant: () => drag.stopAnimation(),
      onPanResponderMove: (_, { dx }) => drag.setValue(direction * Math.min(travel, Math.max(0, direction * dx))),
      onPanResponderRelease: (_, { dx }) => {
        if (direction * dx >= travel / 2) {
          drag.setValue(0);
          onToggle();
        } else reset();
      },
      onPanResponderTerminate: reset,
    });
  }, [direction, drag, onToggle]);

  return <View {...gesture.panHandlers} style={styles.powerGesture}>
    <Pressable accessibilityRole="button" accessibilityLabel={(on ? 'Turn off ' : 'Turn on ') + name}
      accessibilityHint={on ? 'Swipe left or press to turn off' : 'Swipe right or press to turn on'}
      onPress={onToggle} style={[styles.powerTrack, !on && styles.powerTrackOff]}>
      <View style={styles.powerArrows} pointerEvents="none" accessible={false}>
        {[0, 1, 2].map(index => <Icon key={index} name={on ? 'ChevronRight' : 'Back'} size={18} color="#FFF" />)}
      </View>
      <Animated.View pointerEvents="none" style={[styles.powerKnob, {
        left: on ? travel : 0, transform: [{ translateX: drag }],
      }]}><Icon name="Power" size={29} /></Animated.View>
    </Pressable>
  </View>;
}

export default function DeviceDetails({ device, onClose, onToggle, onAlertChange }) {
  const styles = useThemeStyles(baseStyles);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [{ width: panelWidth, height: panelHeight }, setPanelSize] = useState({ width: 0, height: 0 });
  const imageRatio = device.on ? 1086 / 1448 : 994 / 1583;
  const transparentTop = device.on ? 0.057 : 0.096;
  const poweredOnWidth = Math.max(panelWidth * 1.46, panelHeight / (1086 / 1448 - 0.057));
  const visiblePodWidth = poweredOnWidth * (1030 / 1448);
  const imageWidth = Math.max(visiblePodWidth / (device.on ? 1030 / 1448 : 860 / 1583),
    panelHeight / (imageRatio - transparentTop));
  const imageLeft = (panelWidth - imageWidth) / 2 - (device.on ? 0 : imageWidth * (22 / 1583));
  const imageHeight = imageWidth * imageRatio;
  const imageTop = -imageWidth * transparentTop;
  const wifi = wifiLevels[device.signal];
  const readingsPending = device.readingsReadyAt > Date.now();
  const closeAlerts = () => setAlertsOpen(false);
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (alertsOpen) setAlertsOpen(false);
      else onClose();
      return true;
    });
    return () => subscription.remove();
  }, [alertsOpen, onClose]);

  return <View style={styles.details}>
    <SafeAreaView style={sharedStyles.screen}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.detailContent} scrollEnabled={!alertsOpen}
        accessibilityElementsHidden={alertsOpen} importantForAccessibility={alertsOpen ? 'no-hide-descendants' : 'auto'}>
        <Pressable style={styles.detailBack} accessibilityRole="button" accessibilityLabel="Back to Home" hitSlop={8} onPress={onClose}>
          <Icon name="Back" size={20} />
        </Pressable>
        <Label size={20} weight={700} accessibilityRole="header">{device.name}</Label>
        <Label size={12}>{device.room}</Label>
        <PreviewNotice style={styles.detailNotice}>Preview build — readings come from a sample feed. Power controls stay on this phone and do not reach a physical pod.</PreviewNotice>
        <View style={styles.detailActions}>
          <View style={styles.detailAction} accessible accessibilityLabel={`Sample signal indicator: ${wifi.label}, ${device.signal} of 3 bars. Not a live Wi-Fi reading.`}>
            <WifiIcon signal={device.signal} />
          </View>
          <Pressable style={styles.detailAction} accessibilityRole="button" accessibilityLabel="Set Mold Risk Alerts" onPress={() => setAlertsOpen(true)}>
            <Icon name="Bell" size={24} />
          </Pressable>
        </View>
        <View style={[styles.gauges, alertsOpen && styles.hiddenDetail]}>
          {device.on && <>
            <Gauge title="Water Level" value={readingsPending ? null : device.water} colors={['#13B9E7', '#85E3FF']} />
            <Gauge title="Mold Risk" value={readingsPending ? null : device.riskPercent}
              colors={device.risk === 'Medium' ? ['#FFCC32', '#FFF2C0'] : ['#5EDDD1', '#D1FCF2']} />
          </>}
        </View>
        {device.on && !readingsPending && !alertsOpen && <View style={styles.liveStrip}>
          <Label size={11} weight={700}>{device.temperature != null ? `${Number(device.temperature).toFixed(1)}°C` : '—'}</Label>
          <Label size={11} color={muted}>·</Label>
          <Label size={11} color={device.tankFull ? '#B3261E' : muted}>{device.tankFull ? 'Tank full' : `${device.water ?? '—'}% tank`}</Label>
          {device.faultCode != null && <><Label size={11} color={muted}>·</Label><Label size={11} weight={700} color="#B3261E">Fault {device.faultCode}</Label></>}
          {device.tankFull && <Label size={11} weight={700} color="#B3261E">· Empty the tank</Label>}
        </View>}
        {device.on && readingsPending && !alertsOpen && <Label size={11} style={styles.readingsStatus}>Collecting first readings</Label>}
        <View style={[styles.detailPod, alertsOpen && styles.hiddenDetail]}
          onLayout={({ nativeEvent: { layout: { width, height } } }) => setPanelSize({ width, height })}>
          {panelWidth > 0 && <Image source={device.on ? pod : podOff} resizeMode="contain" accessible={false}
            style={{ position: 'absolute', width: imageWidth, height: imageHeight,
              left: imageLeft, top: imageTop }} />}
          <View style={styles.detailPowerArea}>
            <PodPowerSlider on={device.on} name={device.name} onToggle={onToggle} />
            <Label size={11} weight={700}>{device.on ? 'TURN OFF' : 'TURN ON'}</Label>
            <Label size={9} color={muted}>Local preview only — no pod is switched.</Label>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
    {alertsOpen && <AlertSettings settings={device.alerts ?? { buzzer: true, tank: true }} onChange={onAlertChange} onClose={closeAlerts} />}
  </View>;
}

const baseStyles = StyleSheet.create({
  gaugeGroup: { alignItems: 'center', gap: 5 },
  gaugeTrack: { height: 181, width: 45, borderRadius: 22, backgroundColor: '#EDF2F5', justifyContent: 'flex-end', overflow: 'hidden' },
  gaugePlaceholder: { textAlign: 'center', paddingBottom: 7 },
  readingsStatus: { marginTop: -12, marginBottom: 12, textAlign: 'center' },
  liveStrip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 5, marginTop: -8, marginBottom: 10 },
  gaugeFill: { borderRadius: 22, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 5 },
  details: { flex: 1, backgroundColor: '#FCFDFE' },
  detailContent: { flexGrow: 1, alignItems: 'center', paddingTop: 26 },
  detailBack: { position: 'absolute', top: 8, left: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  detailNotice: { alignSelf: 'stretch', marginHorizontal: 22, marginTop: 10 },
  detailActions: { flexDirection: 'row', gap: 9, marginTop: 10, zIndex: 1 },
  detailAction: { width: 47, height: 45, borderRadius: 10, borderWidth: 1, borderColor: '#E5ECF0',
    backgroundColor: '#FFF', alignItems: 'center', justifyContent: 'center', elevation: 2 },
  gauges: { alignSelf: 'stretch', minHeight: 199, flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: 28, marginTop: -12, marginBottom: 21 },
  hiddenDetail: { opacity: 0 },
  detailPod: { width: '100%', maxWidth: 540, flexGrow: 1, minHeight: 320, overflow: 'hidden', justifyContent: 'flex-end' },
  powerGesture: { touchAction: 'pan-y' },
  powerTrack: { width: trackWidth, height: knobWidth, borderRadius: 19, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255, 255, 255, 0.35)' },
  powerTrackOff: { flexDirection: 'row-reverse' },
  powerArrows: { flexDirection: 'row', marginHorizontal: 16 },
  powerKnob: { position: 'absolute', top: 0, width: knobWidth, height: knobWidth, borderRadius: 19, backgroundColor: '#FFF', alignItems: 'center',
    justifyContent: 'center', elevation: 3, shadowColor: '#536474', shadowOpacity: 0.24, shadowRadius: 3,
    shadowOffset: { width: 0, height: 2 } },
  detailPowerArea: { alignItems: 'center', gap: 8, paddingBottom: 25 },
});
