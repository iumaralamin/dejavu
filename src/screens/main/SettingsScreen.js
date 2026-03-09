import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert, Image, Linking, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ChevronLeft, User, Award, HelpCircle, Info, AlertCircle, LogOut } from 'react-native-feather';
import colors from '../../styles/colors';
import { avatarFor, defaultAvatarUri } from '../../utils/avatar';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { logout, getCurrentUser } from '../../firebase/auth';
import { deleteUserAccount } from '../../firebase/firestore';
import { useTheme } from '../../context/ThemeContext';

const SettingsScreen = ({ navigation }) => {
    // theme bridge to trigger re-render on theme change
    useGlobalStyles();
    const styles = getStyles(colors);

    const currentUser = getCurrentUser();
    const resolvedAvatar = avatarFor(currentUser);

    const { mode, toggleTheme } = useTheme();

    useEffect(() => {
        const parent = navigation.getParent && navigation.getParent();
        if (!parent || !parent.setOptions) return;
        // Hide the bottom tab bar while in Settings
        parent.setOptions({ tabBarStyle: { display: 'none' } });
        return () => {
            const isDark = mode === 'dark';
            parent.setOptions({
                tabBarStyle: {
                    backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF',
                    borderTopColor: isDark ? '#2A2A2A' : '#E5E7EB',
                    borderTopWidth: 1,
                    height: 60,
                    paddingBottom: 8,
                    paddingTop: 8,
                },
            });
        };
    }, [navigation, mode]);

    const handleLogout = async () => {
        Alert.alert('Logout', 'Are you sure you want to logout?', [
            { text: 'Cancel', style: 'cancel' },
            {
                text: 'Logout',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await logout();
                    } catch (e) {
                        Alert.alert('Error', 'Failed to logout');
                    }
                },
            },
        ]);
    };

    const handleDeleteAccount = () => {
        Alert.alert(
            'Delete Account',
            'This will permanently delete your account and all data. This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            if (currentUser?.uid) {
                                await deleteUserAccount(currentUser.uid);
                                await logout();
                            }
                        } catch (e) {
                            Alert.alert('Error', 'Failed to delete account');
                        }
                    },
                },
            ]
        );
    };

    const handleResetAppData = () => {
        Alert.alert(
            'Reset App Data',
            'Clear all local app data? This will reset your preferences and cache but keep your account intact.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Reset',
                    style: 'destructive',
                    onPress: () => {
                        // TODO: Implement local data reset
                        Alert.alert('Success', 'App data cleared');
                    },
                },
            ]
        );
    };

    const MenuSection = ({ title, items }) => (
        <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{title}</Text>
            <View style={[styles.menuList, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                {items.map((item, idx) => {
                    if (item.render) {
                        return (
                            <View
                                key={idx}
                                style={[
                                    styles.menuItem,
                                    idx < items.length - 1 && styles.menuItemBorder,
                                    item.isDanger && styles.menuItemDanger,
                                ]}
                            >
                                {item.render()}
                            </View>
                        );
                    }
                    return (
                        <TouchableOpacity
                            key={idx}
                            style={[
                                styles.menuItem,
                                idx < items.length - 1 && styles.menuItemBorder,
                                item.isDanger && styles.menuItemDanger,
                            ]}
                            onPress={item.onPress}
                        >
                            <View style={styles.menuContent}>
                                {item.icon && <View style={styles.menuIcon}>{item.icon}</View>}
                                <View style={styles.menuTextContainer}>
                                    <Text style={[styles.menuLabel, item.isDanger && styles.menuLabelDanger, { color: colors.text }]}>
                                        {item.label}
                                    </Text>
                                    {item.subtitle && <Text style={[styles.menuSubtitle, { color: colors.textLight }]}>{item.subtitle}</Text>}
                                </View>
                            </View>
                            {!item.isDanger && <Text style={[styles.menuArrow, { color: colors.textLight }]}>›</Text>}
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    return (
        <SafeAreaView
            style={[{ flex: 1, backgroundColor: colors.background }, styles.safeArea]}
            edges={['top', 'bottom']}
        >
            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.scrollContent}
            >
                {/* HEADER */}
                <View style={styles.header}>
                    <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
                        <ChevronLeft size={24} color={colors.text} />
                    </TouchableOpacity>
                    <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
                </View>

                {/* ACCOUNT SECTION */}
                <MenuSection
                    title="Account"
                    items={[
                        {
                            label: 'Profile',
                            subtitle: 'Name, photo, bio',
                            icon: (
                                <Image
                                    source={resolvedAvatar && resolvedAvatar !== defaultAvatarUri ? { uri: resolvedAvatar } : require('../../../assets/images/default.png')}
                                    style={{ width: 24, height: 24, borderRadius: 12 }}
                                />
                            ),
                            onPress: () => navigation.navigate('EditProfile'),
                        },


                        {
                            label: 'Account Settings',
                            onPress: () => navigation.navigate('Account'),
                        },

                    ]}
                />

                {/* SCORES / REWARDS SECTION */}
                <MenuSection
                    title="Scores & Rewards"
                    items={[
                        {
                            label: 'View Score',
                            subtitle: 'See your current points',
                            onPress: () => navigation.navigate('ProfileTab', { screen: 'Score' }),
                        },

                        {
                            label: 'Score History',
                            onPress: () => navigation.navigate('ProfileTab', { screen: 'ScoreHistory' }),
                        },
                    ]}
                />

                {/* SUPPORT SECTION */}
                <MenuSection
                    title="Support"
                    items={[
                        {
                            label: 'Help',
                            icon: <HelpCircle size={18} color={colors.text} />,
                            onPress: async () => {
                                try {
                                    await Linking.openURL('https://dejavu.xo.je/help');
                                } catch (e) {
                                    Alert.alert('Error', 'Could not open Help & FAQ. Please visit https://dejavu.xo.je/help');
                                }
                            },
                        },
                        {
                            label: 'Contact Support',
                            onPress: async () => {
                                try {
                                    await Linking.openURL('https://t.me/xtaalbrf');
                                } catch (e) {
                                    Alert.alert('Error', 'Could not open Telegram. Please visit https://t.me/dejavubooks');
                                }
                            },
                        },

                    ]}
                />

                {/* DISPLAY SECTION */}
                <MenuSection
                    title="Display"
                    items={[
                        {
                            render: () => (
                                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                                    <View style={{ flex: 1, paddingRight: 12 }}>
                                        <Text style={styles.menuLabel}>Dark Mode</Text>
                                        <Text style={styles.menuSubtitle}>Use dark theme for the app</Text>
                                    </View>
                                    <Switch
                                        value={mode === 'dark'}
                                        onValueChange={toggleTheme}
                                        trackColor={{ true: colors.primary }}
                                        thumbColor={mode === 'dark' ? colors.surface : undefined}
                                    />
                                </View>
                            ),
                        },
                    ]}
                />

                {/* ABOUT SECTION */}
                <MenuSection
                    title="About"
                    items={[
                        {
                            label: 'App Version',
                            subtitle: 'v1.76.76',
                            icon: <Info size={18} color={colors.text} />,
                        },
                        {
                            label: 'Terms & Conditions',
                            onPress: async () => {
                                try {
                                    await Linking.openURL('https://dejavu.xo.je/tos');
                                } catch (e) {
                                    Alert.alert('Error', 'Could not open Terms & Conditions. Please visit https://dejavu.xo.je/tos');
                                }
                            },
                        },

                    ]}
                />


            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    scrollContent: {
        paddingBottom: 32,
    },
    header: {
        paddingHorizontal: 16,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'center',
    },
    title: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.text,
        marginLeft: 8,
    },
    backButton: {
        padding: 8,
    },
    section: {
        paddingHorizontal: 16,
        marginTop: 20,
    },
    sectionTitle: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 12,
    },
    menuList: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: colors.border,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 14,
        paddingHorizontal: 16,
    },
    menuItemBorder: {
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    menuItemDanger: {
        backgroundColor: `${colors.error}10`,
    },
    menuContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    menuIcon: {
        marginRight: 12,
        width: 24,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarSmall: {
        width: 24,
        height: 24,
        borderRadius: 12,
    },
    menuTextContainer: {
        flex: 1,
    },
    menuLabel: {
        fontSize: 15,
        fontWeight: '500',
        color: colors.text,
    },
    menuLabelDanger: {
        color: colors.error,
        fontWeight: '600',
    },
    menuSubtitle: {
        fontSize: 13,
        color: colors.textLight,
        marginTop: 2,
    },
    menuArrow: {
        fontSize: 18,
        color: colors.textLight,
        marginLeft: 8,
    },
});

export default SettingsScreen;