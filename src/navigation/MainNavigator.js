import React, { useState, useEffect, useMemo } from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import { getFocusedRouteNameFromRoute } from '@react-navigation/native';
import { Home, Upload, Plus, User, Book } from 'react-native-feather';
import { Image, DeviceEventEmitter } from 'react-native';
import { getCurrentUser, onAuthChange } from '../firebase/auth';
import { avatarFor, defaultAvatarUri } from '../utils/avatar';
import { getUserProfile } from '../firebase/firestore';
import colors from '../styles/colors';
import { useTheme } from '../context/ThemeContext';

// Import screens
import HomeScreen from '../screens/main/HomeScreen';
import UploadScreen from '../screens/main/UploadScreen';
import ProfileScreen from '../screens/main/ProfileScreen';
import EditProfileScreen from '../screens/main/EditProfileScreen';
import SettingsScreen from '../screens/main/SettingsScreen';
import AccountScreen from '../screens/main/AccountScreen';
import LibraryScreen from '../screens/main/LibraryScreen';
import OfflineLibraryScreen from '../screens/main/OfflineLibraryScreen';
import ScoreScreen from '../screens/main/ScoreScreen';
import ScoreHistoryScreen from '../screens/main/ScoreHistoryScreen';
import BookDetailScreen from '../screens/main/BookDetailScreen';
import UserProfileScreen from '../screens/main/UserProfileScreen';
import SearchScreen from '../screens/main/SearchScreen';
import PDFViewerScreen from '../screens/main/PDFViewerScreen';
import FollowersListScreen from '../screens/main/FollowersListScreen';
import CollectionScreen from '../screens/main/CollectionScreen';
import NotificationsScreen from '../screens/main/NotificationsScreen';

const Tab = createBottomTabNavigator();
const HomeStack = createStackNavigator();
const LibraryStack = createStackNavigator();
const ProfileStack = createStackNavigator();

// Home Stack
const HomeStackNavigator = () => (
    <HomeStack.Navigator screenOptions={{ headerShown: false }}>
        <HomeStack.Screen name="HomeMain" component={HomeScreen} />
        <HomeStack.Screen name="Notifications" component={NotificationsScreen} />
        <HomeStack.Screen name="BookDetail" component={BookDetailScreen} />
        <HomeStack.Screen name="UserProfile" component={UserProfileScreen} />
        <HomeStack.Screen name="Search" component={SearchScreen} />
        <HomeStack.Screen name="PDFViewer" component={PDFViewerScreen} />
    </HomeStack.Navigator>
);

// Library Stack
const LibraryStackNavigator = () => (
    <LibraryStack.Navigator screenOptions={{ headerShown: false }}>
        <LibraryStack.Screen name="LibraryMain" component={LibraryScreen} />
        <LibraryStack.Screen name="OfflineLibrary" component={OfflineLibraryScreen} />
        <LibraryStack.Screen name="Collection" component={CollectionScreen} />
        <LibraryStack.Screen name="BookDetail" component={BookDetailScreen} />
        <LibraryStack.Screen name="PDFViewer" component={PDFViewerScreen} />
        <LibraryStack.Screen name="Search" component={SearchScreen} />
    </LibraryStack.Navigator>
);

// Profile Stack
const ProfileStackNavigator = () => (
    <ProfileStack.Navigator screenOptions={{ headerShown: false }}>
        <ProfileStack.Screen name="ProfileMain" component={ProfileScreen} />
        <ProfileStack.Screen name="EditProfile" component={EditProfileScreen} />
        <ProfileStack.Screen name="Settings" component={SettingsScreen} />
        <ProfileStack.Screen name="Account" component={AccountScreen} />
        <ProfileStack.Screen name="Score" component={ScoreScreen} />
        <ProfileStack.Screen name="ScoreHistory" component={ScoreHistoryScreen} />
        <ProfileStack.Screen name="BookDetail" component={BookDetailScreen} />
        <ProfileStack.Screen name="UserProfile" component={UserProfileScreen} />
        <ProfileStack.Screen name="FollowersList" component={FollowersListScreen} />
        <ProfileStack.Screen name="PDFViewer" component={PDFViewerScreen} />
    </ProfileStack.Navigator>
);

const shouldHideTabBar = (route) => {
    const routeName = getFocusedRouteNameFromRoute(route) || '';
    return ['BookDetail', 'UserProfile', 'FollowersList', 'Settings', 'Account', 'Notifications'].includes(routeName);
};

const MainNavigator = () => {
    const { mode } = useTheme();
    const [profileAvatar, setProfileAvatar] = useState(null);

    const tabBarStyle = useMemo(() => ({
        backgroundColor: colors.surface,
        borderTopColor: colors.border,
        borderTopWidth: 1,
        height: 60,
        paddingBottom: 8,
        paddingTop: 8,
        barTintColor: colors.surface,
        translucent: false,
    }), [mode]);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            const current = getCurrentUser();
            if (!current) {
                if (mounted) setProfileAvatar(null);
                return;
            }

            try {
                const profile = await getUserProfile(current.uid);
                const avatar = profile?.photoURL || profile?.userAvatar || profile?.profilePhoto || current.photoURL || null;
                if (mounted) setProfileAvatar(avatar);
            } catch (e) {
                console.warn('[MainNavigator] failed to load profile avatar', e);
            }
        };

        load();
        const unsub = onAuthChange(() => load());
        const profileListener = DeviceEventEmitter.addListener('profile:updated', () => load());
        return () => {
            mounted = false;
            if (typeof unsub === 'function') unsub();
            if (profileListener && profileListener.remove) profileListener.remove();
        };
    }, []);

    return (
        <Tab.Navigator
            screenOptions={({ route }) => ({
                headerShown: false,
                tabBarIcon: ({ focused }) => {
                    let IconComponent;

                    switch (route.name) {
                        case 'HomeTab':
                            IconComponent = Home;
                            break;
                        case 'LibraryTab':
                            IconComponent = Book;
                            break;
                        case 'UploadTab':
                            IconComponent = Plus;
                            break;
                        case 'ProfileTab': {
                            const current = getCurrentUser();
                            const candidate = profileAvatar || avatarFor(current);
                            if (candidate && candidate !== defaultAvatarUri) {
                                return (
                                    <Image
                                        source={{ uri: candidate }}
                                        style={{ width: 24, height: 24, borderRadius: 12, borderWidth: focused ? 2 : 0, borderColor: focused ? colors.primary : 'transparent' }}
                                    />
                                );
                            }

                            return (
                                <Image
                                    source={require('../../assets/images/default.png')}
                                    style={{ width: 24, height: 24, borderRadius: 12, borderWidth: focused ? 2 : 0, borderColor: focused ? colors.primary : 'transparent' }}
                                />
                            );
                        }
                        default:
                            IconComponent = Home;
                    }

                    return (
                        <IconComponent
                            size={24}
                            color={focused ? colors.primary : colors.textLight}
                            fill={focused ? colors.primary : 'none'}
                        />
                    );
                },
                tabBarActiveTintColor: colors.primary,
                tabBarInactiveTintColor: colors.textLight,
                tabBarStyle: tabBarStyle,
                tabBarLabelStyle: {
                    fontSize: 12,
                    fontWeight: '500',
                    color: colors.textLight,
                },
            })}
        >
            <Tab.Screen
                name="HomeTab"
                component={HomeStackNavigator}
                options={({ route }) => ({
                    tabBarLabel: 'Home',
                    tabBarStyle: shouldHideTabBar(route) ? { display: 'none' } : tabBarStyle,
                })}
            />
            <Tab.Screen
                name="LibraryTab"
                component={LibraryStackNavigator}
                options={({ route }) => ({
                    tabBarLabel: 'Library',
                    tabBarStyle: shouldHideTabBar(route) ? { display: 'none' } : tabBarStyle,
                })}
            />
            <Tab.Screen
                name="UploadTab"
                component={UploadScreen}
                options={{ tabBarLabel: 'Share', tabBarStyle: tabBarStyle }}
            />
            <Tab.Screen
                name="ProfileTab"
                component={ProfileStackNavigator}
                options={({ route }) => ({
                    tabBarLabel: 'Profile',
                    tabBarStyle: shouldHideTabBar(route) ? { display: 'none' } : tabBarStyle,
                })}
                listeners={({ navigation }) => ({
                    tabPress: () => {
                        navigation.navigate('ProfileTab', { screen: 'ProfileMain' });
                    },
                })}
            />
        </Tab.Navigator>
    );
};
export default MainNavigator;