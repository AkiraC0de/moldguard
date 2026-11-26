import { StyleSheet } from 'react-native';

export const sharedStyles = StyleSheet.create({
  sectionTitle: { marginHorizontal: 4, marginTop: 14, marginBottom: 8 },
  summary: { backgroundColor: '#FFF', borderRadius: 12, marginVertical: 4, padding: 14, gap: 4 },
  alertBackdrop: { flex: 1, backgroundColor: '#00000042' },
  alertPanel: { width: '100%', maxWidth: 520, maxHeight: '100%', borderTopLeftRadius: 20, borderTopRightRadius: 20, backgroundColor: '#FFF', overflow: 'hidden' },
  centerText: { textAlign: 'center' },
  alertDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#DADDE0' },
  screen: { flex: 1 },
});
