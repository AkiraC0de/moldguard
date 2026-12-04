import { GoogleSignin } from '@react-native-google-signin/google-signin';
import { GOOGLE_CLIENT_ID } from './config';

export async function requestGoogleIdToken() {
  GoogleSignin.configure({ webClientId: GOOGLE_CLIENT_ID, offlineAccess: false });
  await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

  const response = await GoogleSignin.signIn();
  if (response?.type === 'cancelled') throw new Error('Google sign-in was cancelled.');

  const idToken = response?.data?.idToken ?? response?.idToken;
  if (!idToken) throw new Error('Google sign-in failed.');
  return { idToken };
}
