import { useThemeStyles, LinearGradient } from '../components/dashboard/theme';
import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon, Label, ink, muted } from '../components/dashboard/ui';
import { sharedStyles } from '../components/dashboard/sharedStyles';
import SwipeableSheet from '../components/dashboard/swipeableSheet';
import DeviceList from '../components/dashboard/deviceList';
import WeatherForecast, { demoWeather, todayLabel } from './weatherForecast';
import { PreviewNotice } from '../components/dashboard/dailyAnalytics';

function Weather({ onPress }) {
  const styles = useThemeStyles(baseStyles);
  return <Pressable accessibilityRole="button" accessibilityLabel="Open sample weather forecast" onPress={onPress}>
    <LinearGradient surface colors={['#EDF3F7', '#DCE7EE']} style={styles.weather}>
      <View style={styles.weatherHeader}>
        <Label size={12} style={styles.weatherDate}>{todayLabel()}</Label>
        <Label size={9} weight={600} color="#526A82" style={styles.sampleBadge}>Sample forecast</Label>
      </View>
      <View style={styles.weatherMain}>
        <View>
          <View style={styles.temperature}>
            <Label size={52} weight={700} style={styles.temperatureNumber}>{demoWeather.temperature}°</Label>
            <Label size={29} weight={400}>C</Label>
          </View>
          <Label size={11}>{demoWeather.condition}</Label>
        </View>
        <View style={styles.feels}>
          <Svg width={27} height={27} viewBox="0 0 32 32">
            <Circle cx={16} cy={16} r={7} fill="#FFD15C" />
            <Path d="M16 1v5m0 20v5M1 16h5m20 0h5M5 5l4 4m14 14 4 4M5 27l4-4M23 9l4-4" stroke="#FFBE3F" strokeWidth={2} strokeLinecap="round" />
          </Svg>
          <Label size={10}>Feels like {demoWeather.temperature}°</Label>
          <View style={styles.weatherRange}>
            {[demoWeather.high, demoWeather.low].map(value => <Label key={value} size={9} color="#FFF" style={styles.weatherChip}>{value}°</Label>)}
          </View>
        </View>
      </View>
      <View style={styles.weatherMetrics}>
        {[['Humidity', `${demoWeather.humidity}%`], ['Precipitation', `${demoWeather.precipitation} mm`], ['Wind', `${demoWeather.wind} km/h`]].map(([title, value]) => (
          <View key={title} style={styles.weatherMetric}><Label size={10}>{title}</Label><Label size={16} weight={700}>{value}</Label></View>
        ))}
      </View>
    </LinearGradient>
  </Pressable>;
}

export default function Home({ visible, onSelect, onToggle, editIds, ...listProps }) {
  const styles = useThemeStyles(baseStyles);
  const [forecastOpen, setForecastOpen] = useState(false);
  const [offlineId, setOfflineId] = useState(null);
  const offlinePod = visible.find(device => device.id === offlineId && !device.on);
  const dismiss = () => setOfflineId(null);

  function openDevice(id) {
    if (editIds !== null) { onSelect(id); return; }
    const device = visible.find(item => item.id === id);
    if (device?.on) onSelect(id);
    else if (device) setOfflineId(id);
  }

  return <>
    {editIds === null && <Weather onPress={() => setForecastOpen(true)} />}
    <PreviewNotice style={styles.previewNotice}>Preview build — device cards show sample readings. Power and mode changes stay on this phone.</PreviewNotice>
    {forecastOpen && <WeatherForecast onClose={() => setForecastOpen(false)} /> }
    <DeviceList {...listProps} visible={visible} editIds={editIds} onSelect={openDevice} onToggle={onToggle} />
    {offlinePod && <Modal transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={dismiss}>
      <View style={[sharedStyles.alertBackdrop, styles.warningBackdrop]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Close offline warning" />
        <SwipeableSheet style={styles.warningSheet} onDismiss={dismiss}>
          <View style={styles.warningIcon}><Icon name="Risk" size={30} color="#995700" /></View>
          <Label size={18} weight={700} accessibilityRole="header" style={sharedStyles.centerText}>This pod is off</Label>
          <Label size={12} color={muted} style={sharedStyles.centerText}>
            Turn on {offlinePod.name} to view its humidity and mold risk.
          </Label>
          <Pressable style={[styles.warningButton, styles.turnOn]} accessibilityRole="button" onPress={() => {
            dismiss();
            onToggle(offlinePod.id);
          }}>
            <Label size={13} weight={600} color="#FFF">Turn on pod</Label>
          </Pressable>
          <Pressable style={styles.warningButton} accessibilityRole="button" onPress={dismiss}>
            <Label size={12} weight={600}>Not now</Label>
          </Pressable>
        </SwipeableSheet>
      </View>
    </Modal>}
  </>;
}

const baseStyles = StyleSheet.create({
  previewNotice: { marginHorizontal: 5, marginVertical: 8 },
  warningBackdrop: { justifyContent: 'flex-end', alignItems: 'center' },
  warningSheet: { alignItems: 'center', gap: 9, paddingHorizontal: 22, paddingBottom: 15 },
  warningIcon: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center', borderRadius: 28, backgroundColor: '#FFF0D5' },
  warningButton: { minHeight: 44, alignSelf: 'stretch', justifyContent: 'center', alignItems: 'center', borderRadius: 12 },
  turnOn: { marginTop: 7, backgroundColor: ink },
  weather: { minHeight: 185, marginHorizontal: 5, borderRadius: 12, paddingHorizontal: 13, paddingTop: 15, paddingBottom: 16, gap: 4 },
  weatherHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  weatherDate: { paddingLeft: 6, flexShrink: 1 },
  sampleBadge: { flexShrink: 0, borderRadius: 9, overflow: 'hidden', backgroundColor: '#FFFFFFB3', paddingHorizontal: 7, paddingVertical: 2 },
  weatherMain: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 5 },
  temperature: { flexDirection: 'row', alignItems: 'baseline' },
  temperatureNumber: { lineHeight: 58 },
  feels: { width: '34%', marginTop: -19, gap: 3 },
  weatherRange: { flexDirection: 'row', gap: 5, flexWrap: 'wrap' },
  weatherChip: { minWidth: 39, borderRadius: 6, overflow: 'hidden', backgroundColor: '#A0B6C2', textAlign: 'center', paddingHorizontal: 5 },
  weatherMetrics: { flexDirection: 'row', gap: 9, marginTop: 2 },
  weatherMetric: { flex: 1, minHeight: 53, paddingVertical: 6, alignItems: 'center', justifyContent: 'center',
    borderRadius: 23, borderColor: '#FFF', borderWidth: StyleSheet.hairlineWidth, backgroundColor: '#F3F7FA' },
});
