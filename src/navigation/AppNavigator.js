import React, { useState, useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { ActivityIndicator, View, DeviceEventEmitter } from 'react-native';
import * as ScreenOrientation from 'expo-screen-orientation';
import SplashScreen from '../screens/SplashScreen';
import AuthNavigator from './AuthNavigator';
import MainNavigator from './MainNavigator';
import PersonalizationScreen from '../screens/auth/PersonalizationScreen';
import WelcomeScreen from '../screens/auth/WelcomeScreen';
import UpdateRequiredScreen from '../screens/main/UpdateRequiredScreen';
import LibraryScreen from '../screens/main/LibraryScreen';
import PDFViewerScreen from '../screens/main/PDFViewerScreen';
import QuotesScreen from '../screens/auth/QuotesScreen';
import { onAuthChange, getCurrentUser } from '../firebase/auth';
import { getUserProfile, getLatestVersion } from '../firebase/firestore';
import { createStackNavigator } from '@react-navigation/stack';
import colors from '../styles/colors';
import * as Constants from 'expo-constants';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Get current app version from app.json
const getCurrentAppVersion = () => {
    return Constants.expoConfig?.version || '1.0.0';
};

const AppNavigator = () => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [needsPersonalization, setNeedsPersonalization] = useState(false);
    const [updateRequired, setUpdateRequired] = useState(false);
    const [latestVersion, setLatestVersion] = useState(null);
    const [currentAppVersion] = useState(getCurrentAppVersion());
    const [alertShown, setAlertShown] = useState(false);
    const isOnline = useNetworkStatus();
    const RootStack = createStackNavigator();

    const isVersionOlder = (currentVersion, latestVersion) => {
        const current = String(currentVersion).split('.').map(Number);
        const latest = String(latestVersion).split('.').map(Number);

        for (let i = 0; i < Math.max(current.length, latest.length); i++) {
            const curr = current[i] || 0;
            const lat = latest[i] || 0;

            if (curr < lat) return true;
            if (curr > lat) return false;
        }
        return false;
    };

    // Auth listener
    useEffect(() => {
        // Try to restore current user synchronously (helps avoid showing login briefly)
        try {
            const current = getCurrentUser();
            if (current) {
                setUser(current);
            }
        } catch (e) {
            // ignore
        }

        const off = onAuthChange(async (u) => {
            setUser(u || null);

            if (u) {
                try {
                    const profile = await getUserProfile(u.uid);
                    // Only ask for personalization if the server explicitly marks the user as NOT personalized
                    // (i.e., `personalized === false`). Don't prompt on missing or undefined fields.
                    // If the profile exists and the `personalized` flag is not explicitly `true`,
                    // require personalization (covers both `false` and missing/undefined values).
                    const needs = !!(profile && profile.personalized !== true);
                    setNeedsPersonalization(needs);
                } catch (e) {
                    console.warn('Failed to load profile:', e);
                    // On failure, do not force personalization
                    setNeedsPersonalization(false);
                }
            } else {
                setNeedsPersonalization(false);
            }

            setLoading(false);
        });

        return () => {
            if (typeof off === 'function') off();
        };
    }, []);

    // Version check: fetch latest version from server and cache it locally for offline checks
    useEffect(() => {
        const LATEST_VERSION_CACHE_KEY = 'app:latestVersion';

        const runChecks = async () => {
            try {
                console.log('[VersionCheck] isOnline:', isOnline, 'currentAppVersion:', currentAppVersion);
                if (isOnline) {
                    // Try to get the latest version from server
                    const latest = await getLatestVersion();
                    console.log('[VersionCheck] fetched latest from server:', latest);
                    if (latest) {
                        setLatestVersion(latest);
                        try { await AsyncStorage.setItem(LATEST_VERSION_CACHE_KEY, String(latest)); } catch (e) { console.warn('Failed to cache latest version', e); }
                        const needs = isVersionOlder(currentAppVersion, latest);
                        console.log('[VersionCheck] needs update (server):', needs);
                        setUpdateRequired(needs);
                        return;
                    }
                }

                // If offline or server didn't return a version, fall back to cached value
                try {
                    const cached = await AsyncStorage.getItem(LATEST_VERSION_CACHE_KEY);
                    console.log('[VersionCheck] cached latest:', cached);
                    if (cached) {
                        setLatestVersion(cached);
                        const needs = isVersionOlder(currentAppVersion, cached);
                        console.log('[VersionCheck] needs update (cached):', needs);
                        setUpdateRequired(needs);
                    } else {
                        // no cached value available
                        setLatestVersion(null);
                        setUpdateRequired(false);
                    }
                } catch (e) {
                    console.warn('Failed to read latest version from cache', e);
                    setLatestVersion(null);
                    setUpdateRequired(false);
                }
            } catch (error) {
                console.warn('Version check failed:', error);
                // best-effort: try to read cached value
                try {
                    const cached = await AsyncStorage.getItem(LATEST_VERSION_CACHE_KEY);
                    if (cached) {
                        setLatestVersion(cached);
                        setUpdateRequired(isVersionOlder(currentAppVersion, cached));
                    }
                } catch (e) { /* ignore */ }
            }
        };

        runChecks();
    }, [currentAppVersion, isOnline]);

    // Quote fetching is handled by `QuotesScreen` now; no app-wide modal shown on home screen.

    // Reset alert flag when back online
    useEffect(() => {
        if (isOnline && alertShown) {
            setAlertShown(false);
        }
    }, [isOnline, alertShown]);

    // Re-check personalization when network returns, or when profile is updated elsewhere in the app
    useEffect(() => {
        let mounted = true;

        const refresh = async () => {
            if (!isOnline || !user) return;
            try {
                const profile = await getUserProfile(user.uid);
                const needs = !!(profile && profile.personalized !== true);
                if (mounted) setNeedsPersonalization(needs);
            } catch (e) {
                console.warn('[PersonalizationCheck] failed to refresh profile', e);
            }
        };

        // Listen for explicit profile updates (e.g., user completed personalization)
        const listener = DeviceEventEmitter.addListener('profile:updated', () => {
            if (mounted) setNeedsPersonalization(false);
            // Also attempt a refresh to make sure Firestore is up-to-date
            refresh();
        });

        // Run a refresh when we regain connectivity
        if (isOnline && user) refresh();

        return () => {
            mounted = false;
            if (listener && listener.remove) listener.remove();
        };
    }, [isOnline, user]);

    const [splashDone, setSplashDone] = React.useState(false);

    // Ensure app is portrait-only by default (PDF viewer can temporarily override)
    React.useEffect(() => {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch((e) => {
            console.warn('[Orientation] failed to lock portrait', e);
        });
    }, []);

    if (!splashDone) {
        // Show our branded splash on startup for at least the splash duration
        return <SplashScreen onDone={() => setSplashDone(true)} />;
    }

    if (loading && splashDone) {
        // If still loading after the splash, show a loader to avoid abrupt transitions
        return (
            <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    if (updateRequired) {
        return (
            <NavigationContainer>
                <RootStack.Navigator screenOptions={{ headerShown: false }}>
                    <RootStack.Screen
                        name="UpdateRequired"
                        component={UpdateRequiredScreen}
                        initialParams={{ latestVersion, currentVersion: currentAppVersion }}
                        options={{ gestureEnabled: false }}
                    />
                </RootStack.Navigator>
            </NavigationContainer>
        );
    }

    if (!isOnline) {
        // When offline show an offline quote screen first. If the user is logged in, allow them
        // to continue to the Offline Library from the quote screen. If not logged in, continue to Welcome.
        return (
            <NavigationContainer>
                <RootStack.Navigator screenOptions={{ headerShown: false }}>
                    <RootStack.Screen
                        name="OfflineQuotes"
                        initialParams={{ offline: true }}
                        options={{ gestureEnabled: false }}
                    >
                        {props => (
                            <QuotesScreen
                                {...props}
                                onFinish={() => {
                                    if (user) {
                                        props.navigation.navigate('OfflineLibrary');
                                    } else {
                                        props.navigation.navigate('Welcome');
                                    }
                                }}
                            />
                        )}
                    </RootStack.Screen>

                    <RootStack.Screen name="Welcome" component={WelcomeScreen} />

                    {user && (
                        <RootStack.Screen
                            name="OfflineLibrary"
                            component={LibraryScreen}
                            options={{ gestureEnabled: false }}
                        />
                    )}

                    {/* Allow opening PDFs even when offline */}
                    <RootStack.Screen name="PDFViewer" component={PDFViewerScreen} />

                    <RootStack.Screen name="Auth" component={AuthNavigator} />
                </RootStack.Navigator>
            </NavigationContainer>
        );
    }

    if (!user) {
        return (
            <NavigationContainer>
                <RootStack.Navigator screenOptions={{ headerShown: false }}>
                    <RootStack.Screen name="Quotes">
                        {props => <QuotesScreen {...props} onFinish={() => props.navigation.navigate('Welcome')} />}
                    </RootStack.Screen>
                    <RootStack.Screen name="Welcome" component={WelcomeScreen} />
                    <RootStack.Screen name="Auth" component={AuthNavigator} />
                </RootStack.Navigator>
            </NavigationContainer>
        );
    }

    if (needsPersonalization) {
        return (
            <NavigationContainer>
                <RootStack.Navigator screenOptions={{ headerShown: false }}>
                    <RootStack.Screen name="Quotes">
                        {props => <QuotesScreen {...props} onFinish={() => props.navigation.navigate('Personalization')} />}
                    </RootStack.Screen>
                    <RootStack.Screen name="Personalization" component={PersonalizationScreen} />
                    <RootStack.Screen name="Main" component={MainNavigator} />
                </RootStack.Navigator>
            </NavigationContainer>
        );
    }

    return (
        <NavigationContainer>
            <RootStack.Navigator screenOptions={{ headerShown: false }}>
                <RootStack.Screen name="Quotes">
                    {props => <QuotesScreen {...props} onFinish={() => props.navigation.navigate('Main')} />}
                </RootStack.Screen>

                {/* Allow opening PDFs from any context */}
                <RootStack.Screen name="PDFViewer" component={PDFViewerScreen} />

                <RootStack.Screen name="Main" component={MainNavigator} />
            </RootStack.Navigator>
        </NavigationContainer>
    );
};

export default AppNavigator;