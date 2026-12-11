import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';

export function isFirebaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_FIREBASE_API_KEY &&
      process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN &&
      process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  );
}

function getFirebaseApp(): FirebaseApp {
  if (getApps().length > 0) return getApps()[0];
  return initializeApp({
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  });
}

/**
 * Launches Google Sign-In popup via Firebase Web SDK (works on http://localhost:3000 & authorized domains)
 * and returns the Firebase ID Token accepted by backend-rsa-online `POST /auth/firebase-login`.
 */
export async function getGoogleWebFirebaseIdToken(): Promise<string> {
  if (!isFirebaseConfigured()) {
    throw new Error(
      'Konfigurasi Firebase Web belum diisi di .env.local (NEXT_PUBLIC_FIREBASE_API_KEY).',
    );
  }
  const app = getFirebaseApp();
  const auth = getAuth(app);
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await signInWithPopup(auth, provider);
  const idToken = await credential.user.getIdToken();
  if (!idToken) {
    throw new Error('Gagal mendapatkan token identitas Google.');
  }
  return idToken;
}
