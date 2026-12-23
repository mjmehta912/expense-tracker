import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';

const emu = import.meta.env.DEV && import.meta.env.VITE_EMU === '1';
// Firebase web config is public by design; firestore.rules is what protects the data.
const app = initializeApp(emu ? { apiKey: 'demo', projectId: 'demo-book' } : { apiKey: "AIzaSyDHkHKIs7LthF_zGb2C8LVDoZ0hUCLzW10", authDomain: "expense-tracker-75e4c.firebaseapp.com", projectId: "expense-tracker-75e4c", storageBucket: "expense-tracker-75e4c.firebasestorage.app", messagingSenderId: "982989424879", appId: "1:982989424879:web:a7aaebb7ef1428c276f31a" });
export const auth = getAuth(app);
export const db = initializeFirestore(app, {
  ignoreUndefinedProperties: true,
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
if (emu) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8085);
}
