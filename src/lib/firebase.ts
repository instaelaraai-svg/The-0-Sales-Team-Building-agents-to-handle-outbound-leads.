import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

let isSigningIn = false;
export const signIn = async () => {
  if (isSigningIn) return;
  isSigningIn = true;
  try {
    return await signInWithPopup(auth, googleProvider);
  } finally {
    isSigningIn = false;
  }
};
export const logOut = () => signOut(auth);
