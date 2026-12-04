import { layout, typeScale, useThemeStyles } from '../components/dashboard/theme';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label, ink } from '../components/dashboard/ui';

const tabs = ['Home', 'Devices', 'Analytics', 'Me'];

export default function BottomNavBar({ activeTab, onSelect }) {
  const styles = useThemeStyles(baseStyles);
  return (
    <SafeAreaView edges={['bottom']} style={styles.navigation}>
      <View style={styles.tabRow} accessibilityRole="tablist" accessibilityLabel="Main navigation">
        {tabs.map(tab => {
          const selected = tab === activeTab;
          return (
            <Pressable key={tab} accessibilityRole="tab" accessibilityLabel={`${tab} tab`}
              accessibilityState={{ selected }} aria-selected={selected}
              hitSlop={{ top: 4, bottom: 4 }}
              style={({ pressed }) => [styles.tab, pressed && styles.pressed]}
              onPress={() => onSelect(tab)}>
              <View style={[styles.tabInner, selected && styles.activeTab]}>
                <Icon name={tab} size={24} color={selected ? ink : '#5C7489'} />
                <Label size={typeScale.caption} weight={selected ? 700 : 500} color={selected ? ink : '#4C6376'}>{tab}</Label>
              </View>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const baseStyles = StyleSheet.create({
  navigation: { backgroundColor: '#FCFDFE', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#D5E2EB' },
  tabRow: { width: '100%', maxWidth: layout.maxContentWidth, alignSelf: 'center', paddingHorizontal: 6,
    flexDirection: 'row' },
  tab: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center' },
  tabInner: { minWidth: 56, minHeight: 52, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center',
    gap: 3, borderRadius: 16 },
  activeTab: { backgroundColor: '#E2EBF1' },
  pressed: { opacity: 0.68 },
});
