// src/firebase.js
import { initializeApp, getApps } from "firebase/app";
import { getAuth, initializeAuth, getReactNativePersistence } from "firebase/auth";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";
import { Platform } from 'react-native';
// AsyncStorage is a native module and may not exist in every client (e.g. plain
// Expo Go).  Loading it unconditionally will produce `getConstants of null` when
// the native side isn't linked, so require it dynamically below.
let ReactNativeAsyncStorage;
if (Platform.OS !== 'web') {
    try {
        ReactNativeAsyncStorage = require('@react-native-async-storage/async-storage').default;
    } catch (e) {
        console.warn('AsyncStorage native module not found, falling back.');
        ReactNativeAsyncStorage = null;
    }
}
import { getStorage } from "firebase/storage";

// Your Web Firebase config
const firebaseConfig = {
    apiKey: "AIzaSyAYE1t6m_ahNoPwhvcto2BhPJ9em9r9jdY",
    authDomain: "dejavu-97e16.firebaseapp.com",
    projectId: "dejavu-97e16",
    storageBucket: "dejavu-97e16.appspot.com",
    messagingSenderId: "558979049666",
    appId: "1:558979049666:web:b8c06f373b2bd65461f35b",
    measurementId: "G-NSGM13LRYF"
};

// Initialize Firebase only if it hasn't been initialized yet
const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];

// Export services
let auth;
// If AsyncStorage is available we can enable native persistence for auth;
// otherwise just fall back to the basic web auth API.
if (ReactNativeAsyncStorage) {
    try {
        auth = initializeAuth(app, {
            persistence: getReactNativePersistence(ReactNativeAsyncStorage),
        });
    } catch (e) {
        console.warn('initializeAuth failed, falling back to getAuth', e);
        auth = getAuth(app);
    }
} else {
    auth = getAuth(app);
}

export { auth };
export const db = getFirestore(app);
export const storage = getStorage(app);

// Enable offline persistence for Firestore only on web —
// React Native builds use the native SDK or firestore cache instead.
// Calling `enableIndexedDbPersistence` on a native client leads to
// `Cannot read property 'getConstants' of null` because the web layer
// tries to access a module that doesn't exist.
//
// This is also where you could configure Firestore cache settings using
// `FirestoreSettings.cache` once the web SDK deprecates the method.

(async () => {
    if (Platform.OS === 'web') {
        try {
            await enableIndexedDbPersistence(db);
            console.log('Firestore offline persistence enabled');
        } catch (err) {
            if (err.code === 'failed-precondition') {
                console.warn('Multiple tabs open, persistence disabled');
            } else if (err.code === 'unimplemented') {
                console.warn('Browser does not support Firestore persistence');
            } else {
                console.warn('Firestore persistence error:', err);
            }
        }
    }
})();
