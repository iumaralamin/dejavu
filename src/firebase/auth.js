import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    sendPasswordResetEmail,
    signOut,
    onAuthStateChanged,
    updateProfile,
} from 'firebase/auth';
import { auth } from './config';
import { createUserProfile, getOrCreateFavouritesCollection, sendWelcomeNotification } from './firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { removeAllLocalDownloadsForUser } from '../utils/downloads';

export const signUp = async (email, password, userData) => {
    try {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;

        await updateProfile(user, {
            displayName: userData.name,
        });

        await createUserProfile(user.uid, {
            email: email,
            name: userData.name,
            displayName: userData.name,
            photoURL: null,
            createdAt: new Date().toISOString(),
        });

        // ensure default Favourites collection exists for the user
        try {
            await getOrCreateFavouritesCollection(user.uid);
        } catch (e) {
            console.warn('Failed to create default Favourites collection:', e);
        }

        // Send welcome notification to new user
        try {
            await sendWelcomeNotification(user.uid);
        } catch (e) {
            console.warn('Failed to send welcome notification:', e);
        }

        return { success: true, user };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const signIn = async (email, password) => {
    try {
        const userCredential = await signInWithEmailAndPassword(auth, email, password);
        // persist last-used email for convenience (not the password)
        try {
            await AsyncStorage.setItem('lastEmail', email);
        } catch (e) {
            console.warn('Failed to persist lastEmail:', e);
        }
        return { success: true, user: userCredential.user };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const logout = async () => {
    try {
        const uid = auth.currentUser && auth.currentUser.uid;
        if (uid) {
            try {
                console.log('[Auth] Logging out, removing local files for user:', uid);
                await removeAllLocalDownloadsForUser(uid);
            } catch (e) {
                console.warn('[Auth] Failed to remove local files during logout:', e);
            }
        }
        await signOut(auth);
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

export const onAuthChange = (callback) => {
    return onAuthStateChanged(auth, (user) => {
        callback && callback(user);
    });
};

export const getCurrentUser = () => {
    return auth.currentUser;
};

export const resetPassword = async (email) => {
    try {
        // In development, simulate sending the email rather than actually invoking Firebase
        if (typeof __DEV__ !== 'undefined' && __DEV__) {
            console.log('[Auth] resetPassword (DEV): simulating password reset for', email);
            // small delay to better simulate network latency
            await new Promise((res) => setTimeout(res, 600));
            return { success: true, fake: true };
        }

        await sendPasswordResetEmail(auth, email);
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
};

// Default export for consumers that require the module object
export default {
    signUp,
    signIn,
    resetPassword,
    logout,
    onAuthChange,
    getCurrentUser,
};