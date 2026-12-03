import React, { useMemo, useState } from 'react';
import Svg, { Path } from 'react-native-svg';
import { Image, Modal, PanResponder, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Icon, Label } from '../components/dashboard/ui';
import { StatusBar, useThemeStyles } from '../components/dashboard/theme';

const pages = [
  ['Welcome to MoldGuard', 'Discover how MoldGuard helps you manage indoor humidity and mold risk.', require('../../assets/moldguard/device.png')],
  ['Real-Time Climate Tracking', 'Monitor temperature and ambient humidity in real time.', require('../../assets/moldguard/microclimate.png')],
  ['Automated Relay Control', 'Switch connected equipment on when humidity reaches your configured threshold.', require('../../assets/moldguard/protection.png')],
  ['Custom Safety Thresholds', 'Set humidity targets that suit each room.', require('../../assets/moldguard/device-control.png')],
  ['Instant Mold Risk Alerts', 'Get notified when mold risk rises or a water tank needs attention.', require('../../assets/moldguard/trends.png')],
];

export function FirstPodTour({ anchor, onAdd, onSkip }) {
  const [size, setSize] = useState(null);
  const { x, y } = anchor;
  const radius = 15;
  const cutout = 'M ' + (x - radius) + ' ' + y + ' a 15 15 0 1 0 30 0 a 15 15 0 1 0 -30 0 Z';
  const cardTop = size ? Math.max(12, Math.min(y + radius + 26, size.height - 210)) : y + radius + 26;
  return <View style={baseStyles.backdrop} pointerEvents="box-none" onLayout={({ nativeEvent }) => setSize(nativeEvent.layout)}>
    {size && <Svg width={size.width} height={size.height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path fill="rgba(18, 37, 55, 0.56)" fillRule="evenodd"
        d={'M 0 0 H ' + size.width + ' V ' + size.height + ' H 0 Z ' + cutout} />
    </Svg>}
    <Pressable style={[baseStyles.target, { left: x - radius, top: y - radius }]}
      accessibilityRole="button" accessibilityLabel="Add your first pod" onPress={onAdd} />
    <View pointerEvents="none" style={[baseStyles.stem, { left: x - 12, top: y + radius }]} />
    <View style={[baseStyles.tourCard, { top: cardTop }]}>
      <Label size={18} weight={700} color="#FFFFFF" accessibilityRole="header">Add your first pod</Label>
      <Label size={12} color="#D2E1EC">Tap the + button to start setting up your MoldGuard Pod.</Label>
      <Pressable style={baseStyles.skip} hitSlop={12} accessibilityRole="button" onPress={onSkip}>
        <Label size={12} color="#D2E1EC">Skip tour</Label>
      </Pressable>
    </View>
  </View>;
}

export default function FirstPodGuide({ onClose }) {
  const styles = useThemeStyles(baseStyles);
  const [index, setIndex] = useState(0);
  const [title, description, image] = pages[index];
  const last = index === pages.length - 1;
  const previous = () => index === 0 ? onClose() : setIndex(index - 1);
  const swipe = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) =>
      Math.abs(gesture.dx) > 14 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dx <= -50 && !last) setIndex(index + 1);
      else if (gesture.dx >= 50) previous();
    },
  }), [index, last]);
  return <Modal visible animationType="fade" onRequestClose={previous}>
    <SafeAreaView style={styles.page}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.guideFrame} {...swipe.panHandlers}>
        <Pressable style={styles.back} accessibilityRole="button" accessibilityLabel={index ? 'Previous page' : 'Close guide'} onPress={previous}>
          <Icon name="Back" size={20} color="#557C90" />
        </Pressable>
        <ScrollView contentContainerStyle={styles.content}>
          {index === 0 && <Image source={image} style={styles.hero} resizeMode="contain" accessible={false} />}
          <Label size={21} weight={700} color="#557C90" style={styles.heading} accessibilityRole="header">{title}</Label>
          <Label size={13} color="#C5D6E6" style={styles.description}>{description}</Label>
          {index > 0 && <View style={styles.photo}><Image source={image} style={styles.photoImage} resizeMode="cover" accessible={false} /></View>}
        </ScrollView>
        <View style={styles.dots} accessible accessibilityLabel={'Page ' + (index + 1) + ' of ' + pages.length}>
          {pages.map(([name], i) => <View key={name} style={[styles.dot, i === index && styles.selectedDot]} />)}
        </View>
        <View style={styles.actions}>
          {index > 0 && !last && <Pressable style={[styles.button, styles.secondary]} onPress={previous} accessibilityRole="button">
            <Label size={13} weight={600} color="#2D3E50">Previous</Label>
          </Pressable>}
          <Pressable style={styles.button} onPress={last ? onClose : () => setIndex(index + 1)} accessibilityRole="button">
            <Label size={13} weight={600} color="#FFFFFF">{last ? 'Got It' : 'Next'}</Label>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  </Modal>;
}

const baseStyles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject },
  target: { position: 'absolute', width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: '#FFF' },
  stem: { position: 'absolute', height: 23, width: 13, borderRightWidth: 2, borderBottomWidth: 2, borderColor: '#FFF',
    transform: [{ skewY: '-28deg' }] },
  tourCard: { position: 'absolute', width: '90%', maxWidth: 520, alignSelf: 'center',
    backgroundColor: '#20394D', padding: 18, gap: 6, borderRadius: 18 },
  skip: { minHeight: 44, marginTop: 5, justifyContent: 'center', alignSelf: 'flex-start' },
  page: { flex: 1, backgroundColor: '#FFFFFF' },
  guideFrame: { flex: 1, width: '100%', maxWidth: 560, alignSelf: 'center' },
  back: { marginLeft: 19, width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  content: { paddingTop: '16%', alignItems: 'center', gap: 12, paddingBottom: 20 },
  hero: { width: 130, height: 142, marginTop: 22, marginBottom: 8 },
  heading: { textAlign: 'center', marginHorizontal: 20 },
  description: { textAlign: 'center', marginHorizontal: 36, lineHeight: 20 },
  photo: { width: '100%', aspectRatio: 1.93, marginTop: 10, overflow: 'hidden' },
  photoImage: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 4, marginBottom: 14 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#E2EAF2' },
  selectedDot: { backgroundColor: '#C4D4E4' },
  actions: { flexDirection: 'row', gap: 14, paddingHorizontal: 29, paddingBottom: 16 },
  button: { flex: 1, minHeight: 44, paddingHorizontal: 10, borderRadius: 9, backgroundColor: '#2D3E50', alignItems: 'center', justifyContent: 'center' },
  secondary: { backgroundColor: '#F2F2F2' },
});
