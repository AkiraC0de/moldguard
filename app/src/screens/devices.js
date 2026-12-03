import { useThemeStyles } from '../components/dashboard/theme';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Label } from '../components/dashboard/ui';
import DeviceList from '../components/dashboard/deviceList';

export default function Devices({ onAdd, onNotifications, editIds, ...listProps }) {
  const styles = useThemeStyles(baseStyles);
  return <View style={styles.content}>
    {editIds === null && <View style={styles.header}>
      <Label size={22} weight={700} accessibilityRole="header" style={styles.heading}>My Devices</Label>
      <Pressable style={styles.action} hitSlop={8} accessibilityRole="button" accessibilityLabel="Add a device" onPress={onAdd}>
        <Icon name="Plus" size={19} />
      </Pressable>
      <Pressable style={styles.action} hitSlop={8} accessibilityRole="button" accessibilityLabel="Notifications" onPress={onNotifications}>
        <Icon name="Bell" size={18} />
      </Pressable>
    </View>}
    <DeviceList {...listProps} editIds={editIds} onAdd={onAdd} compact />
  </View>;
}

const baseStyles = StyleSheet.create({
  content: { paddingLeft: 5, paddingRight: 12, paddingTop: 3 },
  header: { minHeight: 42, flexDirection: 'row', alignItems: 'center', paddingLeft: 7, marginRight: -5 },
  heading: { flex: 1 },
  action: { width: 30, height: 40, alignItems: 'center', justifyContent: 'center' },
});
