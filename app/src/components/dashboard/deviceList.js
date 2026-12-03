import { useThemeStyles } from './theme';
import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, StyleSheet, View } from 'react-native';
import { Icon, Label, ink, muted } from './ui';
import DeviceCard from './deviceCard';
import { SafeAreaView } from 'react-native-safe-area-context';

const filters = ['Favorites', 'All Devices', 'Bedroom'];

export function DeviceEditToolbar({ count, allFavorites, onFavorite, onDelete }) {
  const styles = useThemeStyles(baseStyles);
  const [confirming, setConfirming] = useState(false);

  return <SafeAreaView edges={['bottom']} style={styles.footer}>
    <View style={styles.actions}>
      {confirming && <Label size={12} weight={600} style={styles.center} accessibilityLiveRegion="polite">
        {count === 1 ? 'Delete this device?' : `Delete these ${count} devices?`}
      </Label>}
      <View style={styles.actionRow}>
        <Pressable accessibilityRole="button" disabled={!count} accessibilityState={{ disabled: !count }}
          style={[styles.action, !count && styles.disabled]}
          onPress={confirming ? onDelete : () => setConfirming(true)}>
          <Icon name="Trash" size={20} color="#A8323D" />
          <Label size={12} weight={600} color="#A8323D">{confirming ? 'Confirm delete' : 'Delete'}</Label>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={!count} accessibilityState={{ disabled: !count }}
          style={[styles.action, !count && styles.disabled]}
          onPress={confirming ? () => setConfirming(false) : onFavorite}>
          {!confirming && <Label size={21} color="#A76300">{allFavorites ? '★' : '☆'}</Label>}
          <Label size={12} weight={600}>{confirming ? 'Cancel' : allFavorites ? 'Unfavorite' : 'Favorite'}</Label>
        </Pressable>
      </View>
    </View>
  </SafeAreaView>;
}

export default function DeviceList({ visible, compact = false, bluetoothMode = false, filter, setFilter, onSelect, onToggle, onAdd, onLoadDemo, editIds = null, onManage }) {
  const styles = useThemeStyles(baseStyles);
  const editing = editIds !== null;
  const [{ shake, clockwise, counterclockwise }] = useState(() => {
    const value = new Animated.Value(0);
    return {
      shake: value,
      clockwise: value.interpolate({ inputRange: [-1, 1], outputRange: ['-1.4deg', '1.4deg'] }),
      counterclockwise: value.interpolate({ inputRange: [-1, 1], outputRange: ['1.4deg', '-1.4deg'] }),
    };
  });
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    if (Platform.OS === 'web') {
      const query = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
      const update = () => { setReduceMotion(query?.matches ?? false); };
      update();
      query?.addEventListener?.('change', update);
      return () => query?.removeEventListener?.('change', update);
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (active) setReduceMotion(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', value => { setReduceMotion(value); });
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!editing || reduceMotion) return;
    const wiggle = Animated.loop(Animated.sequence([1, -1].map(toValue => Animated.timing(shake, {
      toValue, duration: 110, useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    }))));
    wiggle.start();
    return () => { wiggle.stop(); shake.setValue(0); };
  }, [editing, reduceMotion, shake]);

  return <>
    <View style={styles.filters}>
      {!bluetoothMode && filters.map(item => <Pressable key={item} accessibilityRole="button" accessibilityState={{ selected: filter === item }} hitSlop={{ top: 14, bottom: 14 }}
        hitSlop={5} onPress={() => setFilter(item)}>
        <Label size={filter === item ? 14 : 12} weight={600} color={filter === item ? ink : muted}>{item}</Label>
      </Pressable>)}
    </View>
    {visible.length > 0 ? <View style={compact ? styles.grid : styles.list}>
      {visible.map((device, index) => <Animated.View key={device.id}
        style={[compact && styles.compactItem, {
          transform: [{ rotate: index % 2 ? clockwise : counterclockwise }],
        }]}>
        <DeviceCard device={device} compact={compact} editing={editing} checked={editIds?.includes(device.id)}
          showFavorite={device.favorite}
          onDetails={() => onSelect(device.id)} onManage={() => onManage(device.id)} onToggle={() => onToggle(device.id)} />
      </Animated.View>)}
    </View> : filter !== 'Bedroom' ? <View style={styles.emptyFavorites}>
      <Label size={12} style={styles.center}>{filter === 'Favorites' ? 'Add devices and select them as Favorites to access them from Home.' : 'Add a MoldGuard Pod to start monitoring your room.'}</Label>
      <Label size={10} color={muted} style={styles.center}>Already paired a device? Open All Devices and press and hold its card.</Label>
      <Pressable accessibilityRole="button" style={styles.add} onPress={onAdd}>
        <Icon name="Plus" size={15} /><Label size={11} weight={600}>Add devices</Label>
      </Pressable>
      {onLoadDemo && filter === 'Favorites' && <Pressable accessibilityRole="button" hitSlop={8} onPress={onLoadDemo}>
        <Label size={11} color={muted} style={styles.center}>or load demo data</Label>
      </Pressable>}
    </View> : <Label color={muted}>No devices in this view.</Label>}
  </>;
}

const baseStyles = StyleSheet.create({
  filters: { flexDirection: 'row', gap: 19, alignItems: 'center', marginTop: 12, marginBottom: 12, paddingHorizontal: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  list: { gap: 12, marginRight: 7 },
  compactItem: { flexGrow: 1, flexBasis: '44%', maxWidth: '49%' },
  footer: { alignItems: 'center', paddingHorizontal: 14, paddingBottom: 8 },
  actions: { width: '100%', maxWidth: 340, borderRadius: 24, padding: 5, gap: 4, backgroundColor: '#F4F9FC',
    borderWidth: 1, borderColor: '#C2D8E6' },
  actionRow: { flexDirection: 'row', gap: 5 },
  action: { flex: 1, minHeight: 55, alignItems: 'center', justifyContent: 'center', gap: 3 },
  disabled: { opacity: 0.45 },
  emptyFavorites: { minHeight: 120, alignItems: 'center', justifyContent: 'center', gap: 7, padding: 13, borderRadius: 18,
    backgroundColor: '#C7D9E5', borderColor: '#66899E', borderWidth: 1, borderStyle: 'dashed' },
  center: { textAlign: 'center' },
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, minHeight: 35, borderRadius: 18, backgroundColor: '#EEF5F9' },
});
