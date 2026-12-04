import React, { useState } from 'react';
import { Image, Modal, Pressable, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label } from '../components/dashboard/ui';
import { useTheme } from '../components/dashboard/theme';

// "Cumulus cloud -2025.jpg" by Ani Vincent, Wikimedia Commons (CC0).
const skyPhoto = require('../../assets/moldguard/weather-sky.jpg');

export function todayLabel(date = new Date()) {
  return date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
}

export const demoWeather = {
  date: 'Thursday, September 17, 2026',
  temperature: 28,
  high: 32,
  low: 23,
  condition: 'Partly Sunny',
  humidity: 65,
  precipitation: 2,
  wind: 12,
};

const hours = [
  ['Now', '⛅', demoWeather.temperature, demoWeather.precipitation, demoWeather.wind],
  ['10 AM', '☀️', 29, 0, 13],
  ['11 AM', '☀️', 30, 0, 14],
  ['12 PM', '⛅', 31, 1, 15],
  ['1 PM', '⛅', 32, 1, 16],
  ['2 PM', '🌦️', 31, 3, 17],
  ['3 PM', '🌦️', 30, 4, 16],
  ['4 PM', '⛅', 29, 1, 13],
];

const days = [
  ['Today', '⛅', demoWeather.low, demoWeather.high],
  ['Fri', '☀️', 24, 33],
  ['Sat', '☀️', 25, 34],
  ['Sun', '🌦️', 24, 31],
  ['Mon', '⛅', 23, 32],
  ['Tue', '🌧️', 22, 29],
  ['Wed', '⛅', 23, 31],
];
const minLow = Math.min(...days.map(day => day[2]));
const maxHigh = Math.max(...days.map(day => day[3]));
const span = maxHigh - minLow;
const modes = [
  { label: 'Temperature', icon: 'Temperature', index: 2, unit: '°' },
  { label: 'Rain', icon: 'DropOutline', index: 3, unit: ' mm' },
  { label: 'Wind', icon: 'Wind', index: 4, unit: ' km/h' },
];

export default function WeatherForecast({ onClose }) {
  const { dark } = useTheme();
  const [mode, setMode] = useState(modes[0]);
  const skyBase = dark ? '#142B43' : '#3A78AC';

  return <Modal animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
    <LinearGradient colors={[skyBase, skyBase, dark ? '#0E1E34' : '#5C98CA']} locations={[0, 0.5, 1]} style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <View pointerEvents="none" style={styles.sky}>
        <Image source={skyPhoto} style={styles.skyPhoto} resizeMode="cover" accessible={false} />
        <LinearGradient colors={[dark ? '#081D36AA' : '#102E5270', dark ? '#112C4CA6' : '#326FA056', skyBase]}
          locations={[0, 0.46, 1]} style={StyleSheet.absoluteFill} />
      </View>
      <SafeAreaView style={styles.screen}>
        <View style={styles.toolbar}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back to Home" hitSlop={8} onPress={onClose} style={styles.back}>
            <Icon name="Back" color="#FFF" size={22} />
          </Pressable>
          <Label size={10} weight={600} color="#FFF" style={styles.demo} accessibilityLabel="Sample forecast. Demo data, not live weather.">Sample forecast</Label>
        </View>
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          <View style={styles.current}>
            <Label size={14} weight={600} color="#FFF" accessibilityRole="header">Weather forecast</Label>
            <Label size={82} weight={400} color="#FFF" style={styles.currentTemperature}>{demoWeather.temperature}°</Label>
            <Label size={19} weight={500} color="#FFF">{demoWeather.condition}</Label>
            <Label size={15} color="#FFF">H: {demoWeather.high}°  L: {demoWeather.low}°</Label>
            <Label size={11} color="#DCEFFC">Demo data — not live weather</Label>
          </View>

          <View style={[styles.panel, dark && styles.darkPanel]}>
            <View style={styles.hourHeader}>
              <View style={styles.heading}>
                <Label size={15} weight={600} color="#FFF" accessibilityRole="header">Hourly forecast</Label>
                <Label size={11} color="#DCEFFC">{mode.label}{mode.index === 2 ? ' (°C)' : ''}</Label>
              </View>
              <View style={styles.picker}>
                {modes.map(option => <Pressable key={option.label} accessibilityRole="button" accessibilityLabel={option.label}
                  accessibilityState={{ selected: mode === option }} onPress={() => setMode(option)}
                  style={[styles.mode, mode === option && styles.selected]}>
                  <Icon name={option.icon} size={17} color="#FFF" />
                </Pressable>)}
              </View>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hours}>
              {hours.map(hour => <View key={hour[0]} style={styles.hour}>
                <Label size={12} weight={600} color="#FFF">{hour[0]}</Label>
                <Label size={22} color="#FFF">{hour[1]}</Label>
                <Label size={12} weight={600} color="#FFF">{hour[mode.index]}{mode.unit}</Label>
              </View>)}
            </ScrollView>
          </View>

          <View style={[styles.panel, dark && styles.darkPanel]}>
            <Label size={15} weight={600} color="#FFF" accessibilityRole="header" style={styles.dailyTitle}>7-day forecast</Label>
            {days.map(([day, icon, low, high]) => <View key={day} style={styles.day}>
              <Label size={13} weight={600} color="#FFF" style={styles.dayName}>{day}</Label>
              <Label size={19} color="#FFF" style={styles.dayIcon}>{icon}</Label>
              <Label size={13} color="#DCEFFC" style={styles.dayTemp}>{low}°</Label>
              <View style={styles.range}>
                <LinearGradient colors={['#83DFCB', '#FFCE57', '#FFA53A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                  style={[styles.rangeFill, { left: `${(low - minLow) / span * 100}%`, width: `${(high - low) / span * 100}%` }]}>
                  {day === 'Today' && <View style={[styles.nowDot, { left: `${(demoWeather.temperature - low) / (high - low) * 100}%` }]} />}
                </LinearGradient>
              </View>
              <Label size={13} color="#FFF" style={styles.dayTemp}>{high}°</Label>
            </View>)}
          </View>
        </ScrollView>
      </SafeAreaView>
    </LinearGradient>
  </Modal>;
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sky: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%', maxHeight: 400, overflow: 'hidden' },
  skyPhoto: { width: '100%', height: '100%' },
  toolbar: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { width: 42, height: 42, borderRadius: 21, backgroundColor: '#153E6170', alignItems: 'center', justifyContent: 'center' },
  demo: { paddingHorizontal: 11, paddingVertical: 5, borderRadius: 12, backgroundColor: '#153E6170', overflow: 'hidden' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 16, paddingBottom: 20, gap: 12 },
  current: { minHeight: 237, alignItems: 'center', justifyContent: 'center' },
  currentTemperature: { lineHeight: 95, fontVariant: ['tabular-nums'] },
  panel: { backgroundColor: '#1E5F9C99', borderColor: '#D8EFFF28', borderWidth: 1, borderRadius: 20, overflow: 'hidden' },
  darkPanel: { backgroundColor: '#123456C9' },
  hourHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 13, paddingTop: 12 },
  heading: { flex: 1 },
  picker: { flexDirection: 'row', backgroundColor: '#103C6655', borderRadius: 19, padding: 3 },
  mode: { width: 34, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: '#B7E1FA40' },
  hours: { minWidth: '100%', justifyContent: 'space-between', paddingVertical: 12, paddingHorizontal: 7 },
  hour: { width: 61, minHeight: 83, alignItems: 'center', justifyContent: 'space-between' },
  dailyTitle: { paddingHorizontal: 13, paddingTop: 12, paddingBottom: 3 },
  day: { minHeight: 45, marginHorizontal: 13, flexDirection: 'row', alignItems: 'center', gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#D8EFFF40' },
  dayName: { width: 51 },
  dayIcon: { width: 29, textAlign: 'center' },
  dayTemp: { minWidth: 32, textAlign: 'center' },
  range: { flex: 1, height: 6, borderRadius: 3, backgroundColor: '#133D6D65', justifyContent: 'center' },
  rangeFill: { height: 6, borderRadius: 3, position: 'absolute', justifyContent: 'center' },
  nowDot: { position: 'absolute', width: 7, height: 7, borderRadius: 4, backgroundColor: '#FFF', borderWidth: 1, borderColor: '#245786', marginLeft: -3 },
});
