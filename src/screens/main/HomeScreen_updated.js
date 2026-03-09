import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Animated,
    Platform,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, Bell } from 'react-native-feather';

import BookCard from '../../components/book/BookCard';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { getCurrentUser, onAuthChange } from '../../firebase/auth';
import { subscribeNotifications } from '../../firebase/firestore';

import { db } from '../../firebase/config';
import {
    collection,
    query,
    orderBy,
    limit,
    onSnapshot,
} from 'firebase/firestore';

const HEADER_HEIGHT = 64;

const HomeScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const insets = useSafeAreaInsets();

    const [featuredBooks, setFeaturedBooks] = useState([]);
    const [recentBooks, setRecentBooks] = useState([]);
    const [trendingBooks, setTrendingBooks] = useState([]);
    const [refreshing, setRefreshing] = useState(false);
    const [showFab, setShowFab] = useState(true);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);

    const headerTranslate = useRef(new Animated.Value(0)).current;
    const lastScrollY = useRef(0);
    const lastFabOffset = useRef(0);

    // Subscribe to unread notifications for badge count
    useEffect(() => {
        let unsubNotifications = null;
        const off = onAuthChange((user) => {
            if (!user) {
                setUnreadCount(0);
                if (unsubNotifications) {
                    unsubNotifications();
                    unsubNotifications = null;
                }
                return;
            }
            try {
                if (unsubNotifications) unsubNotifications();
                unsubNotifications = subscribeNotifications(user.uid, (items) => {
                    const count = items.filter(n => !n.read).length;
                    setUnreadCount(count);
                });
            } catch (e) {
                console.error('HomeScreen notifications subscribe error', e);
            }
        });
        return () => {
            if (unsubNotifications) unsubNotifications();
            if (typeof off === 'function') off();
        };
    }, []);

    // Listen for navigation state changes to hide badge when Notifications is open
    useEffect(() => {
        const unsubscribe = navigation.addListener('state', () => {
            // Get the current navigation state to check if Notifications screen is active
            const state = navigation.getState();
            let isNotifOpen = false;

            // Check if ProfileTab is focused and Notifications is the active screen
            if (state && state.routes) {
                const profileTab = state.routes.find(r => r.name === 'ProfileTab');
                if (profileTab && profileTab.state) {
                    const activeRoute = profileTab.state.routes[profileTab.state.index];
                    if (activeRoute && activeRoute.name === 'Notifications') {
                        isNotifOpen = true;
                    }
                }
            }

            setIsNotificationsOpen(isNotifOpen);
        });

        return unsubscribe;
    }, [navigation]);

    /* ---------------- HEADER ANIMATION ---------------- */
    const showHeader = () =>
        Animated.timing(headerTranslate, {
            toValue: 0,
            duration: 180,
            useNativeDriver: true,
        }).start();

    const hideHeader = () =>
        Animated.timing(headerTranslate, {
            toValue: -(HEADER_HEIGHT + insets.top),
            duration: 180,
            useNativeDriver: true,
        }).start();

    const handleScroll = (y) => {
        const dy = y - lastScrollY.current;
        if (Math.abs(dy) < 6) return;

        dy > 0 ? hideHeader() : showHeader();
        lastScrollY.current = y;
    };

    /* ---------------- MERGE BOOK LISTS ---------------- */
    const mergeUnique = (...arrays) => {
        const seen = new Set();
        return arrays
            .flat()
            .filter(item => {
                if (!item?.id || seen.has(item.id)) return false;
                seen.add(item.id);
                return true;
            });
    };

    /* ---------------- FIREBASE LISTENERS ---------------- */
    useEffect(() => {
        const booksRef = collection(db, 'books');

        const unsubRecent = onSnapshot(
            query(booksRef, orderBy('createdAt', 'desc'), limit(50)),
            snap => setRecentBooks(snap.docs.map(d => ({ id: d.id, ...d.data() })))
        );

        const unsubFeatured = onSnapshot(
            query(booksRef, orderBy('downloadCount', 'desc'), limit(6)),
            snap => setFeaturedBooks(snap.docs.map(d => ({ id: d.id, ...d.data() })))
        );

        const unsubTrending = onSnapshot(
            query(booksRef, orderBy('likeCount', 'desc'), limit(6)),
            snap => setTrendingBooks(snap.docs.map(d => ({ id: d.id, ...d.data() })))
        );

        return () => {
            unsubRecent();
            unsubFeatured();
            unsubTrending();
        };
    }, []);

    const books = mergeUnique(recentBooks, featuredBooks, trendingBooks);

    /* ---------------- REFRESH ---------------- */
    const onRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 600);
    };

    /* ---------------- RENDER ---------------- */
    const renderItem = ({ item }) => (
        <BookCard
            book={item}
            onPress={() =>
                navigation.navigate('BookDetail', { bookId: item.id })
            }
        />
    );

    const ListHeader = () => (
        <View style={styles.section}>
            <Text style={styles.sectionTitle}>Feed</Text>
        </View>
    );

    return (
        <SafeAreaView style={globalStyles.container} edges={['top']}>
            {/* HEADER */}
            <Animated.View
                style={[
                    styles.header,
                    {
                        paddingTop: insets.top,
                        height: HEADER_HEIGHT + insets.top,
                        transform: [{ translateY: headerTranslate }],
                        backgroundColor:
                            Platform.OS === 'android'
                                ? colors.surface
                                : colors.surface,
                    },
                ]}
            >
                <Text style={styles.appName}>Deja Vu Books</Text>

                <View style={styles.headerActions}>
                    <TouchableOpacity
                        style={styles.headerButton}
                        onPress={() => navigation.navigate('Search')}
                    >
                        <Search size={22} color={colors.text} />
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.headerButton} onPress={() => navigation.navigate('ProfileTab', { screen: 'Notifications' })}>
                        <Bell size={22} color={colors.text} />
                        {unreadCount > 0 && !isNotificationsOpen && (
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                </View>
            </Animated.View>

            {/* FEED */}
            <FlatList
                data={books}
                keyExtractor={item => item.id}
                renderItem={renderItem}
                ListHeaderComponent={ListHeader}
                refreshing={refreshing}
                onRefresh={onRefresh}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingTop: HEADER_HEIGHT + insets.top,
                    paddingBottom: insets.bottom + 80,
                }}
                scrollEventThrottle={16}
                onScroll={e => {
                    const y = e.nativeEvent.contentOffset.y;

                    if (y > lastFabOffset.current + 5) setShowFab(false);
                    if (y < lastFabOffset.current - 5) setShowFab(true);
                    lastFabOffset.current = y;

                    handleScroll(y);
                }}
            />

            {/* FLOATING ACTION BUTTON */}
            <TouchableOpacity
                style={[
                    styles.fab,
                    {
                        bottom: insets.bottom + 20,
                        opacity: showFab ? 1 : 0,
                        transform: [{ translateY: showFab ? 0 : 40 }],
                    },
                ]}
                pointerEvents={showFab ? 'auto' : 'none'}
                onPress={() => navigation.navigate('UploadTab')}
            >
                <Text style={styles.fabIcon}>📚</Text>
            </TouchableOpacity>
        </SafeAreaView>
    );
};

/* ---------------- STYLES ---------------- */
const getStyles = (c) => StyleSheet.create({
    header: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
    },
    appName: {
        fontSize: 20,
        fontWeight: '700',
        color: colors.primary,
    },
    headerActions: {
        flexDirection: 'row',
    },
    headerButton: {
        padding: 8,
        marginLeft: 8,
        borderRadius: 8,
        backgroundColor: colors.background,
    },
    section: {
        paddingHorizontal: 16,
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: colors.text,
    },
    fab: {
        position: 'absolute',
        right: 20,
        backgroundColor: colors.primary,
        borderRadius: 50,
        paddingHorizontal: 22,
        paddingVertical: 16,
        elevation: 8,
        shadowColor: colors.primary,
        shadowOpacity: 0.3,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
    },
    fabIcon: {
        fontSize: 24,
        color: '#fff',
    },
    badge: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: colors.primary,
        borderRadius: 10,
        minWidth: 20,
        height: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    badgeText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },
});

export default HomeScreen;
