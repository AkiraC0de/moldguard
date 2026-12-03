import { useThemeStyles } from '../components/dashboard/theme';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label, ink } from '../components/dashboard/ui';

const tabs = ['Home', 'Devices', 'Analytics', 'Me'];

export default function BottomNavBar({ activeTab, onSelect }) {
  const styles = useThemeStyles(baseStyles);
  return (
    <SafeAreaView edges={['bottom']} style={styles.navigation}>
      <View style={styles.tabRow}>
        {tabs.map(tab => {
          const selected = tab === activeTab;
          return (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected }} aria-selected={selected}
              style={styles.tab} onPress={() => onSelect(tab)}>
              <View style={[styles.tabInner, selected && styles.activeTab]}>
                <Icon name={tab} size={25} color={selected ? ink : '#A6BECD'} />
                <Label size={10} color={selected ? undefined : '#5E7A90'}>{tab}</Label>
              </View>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  navigation: { backgroundColor: '#FCFDFE' },
  tabRow: { minHeight: 61, flexDirection: 'row' },
  tab: { flex: 1, alignItems: 'center' },
  tabInner: { width: 60, minHeight: 61, alignItems: 'center', justifyContent: 'center', gap: 3 },
  activeTab: { backgroundColor: '#E2EBF1', borderTopLeftRadius: 32, borderTopRightRadius: 32 },
});
