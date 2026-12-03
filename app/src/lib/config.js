import Constants from 'expo-constants';
import { Platform } from 'react-native';

function devHost() {
  const hostUri = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '';
  return hostUri.split(':')[0] || 'localhost';
}

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL ||
  (Platform.OS === 'web' ? 'http://localhost:3001' : `http://${devHost()}:3001`)
).replace(/\/$/, '');

export const GOOGLE_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID || '';

export const GOOGLE_REDIRECT_URI =
  process.env.EXPO_PUBLIC_GOOGLE_REDIRECT_URI ||
  (Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.origin
    : 'moldguardmobile://auth');
