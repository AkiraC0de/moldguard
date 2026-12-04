import React from 'react';
import { Pressable, ScrollView, StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label } from '../components/dashboard/ui';
import { useTheme } from '../components/dashboard/theme';
import { legalDocuments } from './legalDocuments';

export default function LegalDocument({ document, onBack, onPrivacySettings }) {
  const { dark } = useTheme();
  const { title, heading, sections } = legalDocuments[document];

  return <SafeAreaView style={[styles.screen, dark && styles.dark]}>
    <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
    <View style={styles.toolbar}>
      <Pressable onPress={onBack} hitSlop={8} style={styles.back} accessibilityRole="button" accessibilityLabel="Back">
        <Icon name="Back" size={22} color="#577C8E" />
      </Pressable>
      <Label size={15} weight={700} style={styles.toolbarTitle}>{title}</Label>
      <View style={styles.back} />
    </View>
    <ScrollView contentContainerStyle={styles.content}>
      <Label size={18} weight={700} accessibilityRole="header">{heading}</Label>
      {sections.map((section, index) => <View key={index} style={styles.section}>
        {section.map((line, lineIndex) => {
          if (line.heading) return <Label key={lineIndex} size={14} weight={700} accessibilityRole="header" style={styles.body}>{line.heading}</Label>;
          if (line.bullet) return <View key={lineIndex} style={styles.bullet}>
            <Label size={13} style={styles.body}>•</Label>
            <Label size={13} style={[styles.body, styles.fill]}>{line.bullet}</Label>
          </View>;
          return <Label key={lineIndex} size={13} style={styles.body}>{line.text}</Label>;
        })}
      </View>)}
      {!!onPrivacySettings && <Pressable accessibilityRole="button" onPress={onPrivacySettings} style={styles.settings}>
        <Label size={13} weight={600}>Privacy Settings</Label>
      </Pressable>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  dark: { backgroundColor: '#111D2A' },
  toolbar: { width: '100%', maxWidth: 560, alignSelf: 'center', minHeight: 50,
    paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center' },
  toolbarTitle: { flex: 1, textAlign: 'center' },
  back: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', paddingHorizontal: 32,
    paddingTop: 12, paddingBottom: 28, gap: 22 },
  section: { gap: 2 },
  body: { lineHeight: 22 },
  bullet: { flexDirection: 'row', gap: 7, paddingLeft: 6 },
  fill: { flex: 1 },
  settings: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
});
