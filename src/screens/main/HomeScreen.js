import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    FlatList,
    Animated,
    Platform,
    ActivityIndicator,
    DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Search, Bell, Download } from 'react-native-feather';

import BookCard from '../../components/book/BookCard';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { getCurrentUser, onAuthChange } from '../../firebase/auth';
import { subscribeNotifications, getUserProfile } from '../../firebase/firestore';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { subscribeNotificationOpen, setNotificationOpen } from '../../utils/notificationBadge';

import { db } from '../../firebase/config';
import {
    collection,
    query,
    orderBy,
    limit,
    startAfter,
    getDocs,
    onSnapshot,
    where,
} from 'firebase/firestore';

const HEADER_HEIGHT = 64;

const HomeScreen = ({ navigation }) => {
    // ensure component re-renders when theme changes
    useGlobalStyles();
    const styles = getStyles(colors);

    const insets = useSafeAreaInsets();
    const isOnline = useNetworkStatus();

    const [recentBooks, setRecentBooks] = useState([]);
    const [allOtherBooks, setAllOtherBooks] = useState([]);
    const [refreshing, setRefreshing] = useState(false);
    const [unreadCount, setUnreadCount] = useState(0);
    const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
    const [userCategories, setUserCategories] = useState([]);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [loadingMoreOther, setLoadingMoreOther] = useState(false);
    const [hasMoreOther, setHasMoreOther] = useState(true);
    const [downloadChangeKey, setDownloadChangeKey] = useState(0);

    // Pagination state
    const lastDocRef = useRef(null);
    const lastDocRefOther = useRef(null);
    const PAGE_SIZE = 20;

    const headerTranslate = useRef(new Animated.Value(0)).current;
    const lastScrollY = useRef(0);

    // Subscribe to unread notifications for badge count
    useEffect(() => {
        let unsubNotifications = null;
        const off = onAuthChange((user) => {
            if (!user) {
                setUnreadCount(0);
                setUserCategories([]);
                if (unsubNotifications) {
                    unsubNotifications();
                    unsubNotifications = null;
                }
                return;
            }

            // Fetch user's personalization categories
            const fetchUserPreferences = async () => {
                try {
                    const profile = await getUserProfile(user.uid);
                    if (profile?.categories && Array.isArray(profile.categories)) {
                        setUserCategories(profile.categories);
                    }
                } catch (e) {
                    console.error('Failed to fetch user preferences:', e);
                }
            };
            fetchUserPreferences();

            try {
                if (unsubNotifications) unsubNotifications();
                unsubNotifications = subscribeNotifications(user.uid, (items) => {
                    try {
                        const count = items.filter(n => !n.read).length;
                        setUnreadCount(count);
                    } catch (e) {
                        console.error('HomeScreen compute unread error', e);
                        const count = items.filter(n => !n.read).length;
                        setUnreadCount(count);
                    }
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

    // Subscribe to notification-open flag set by NotificationsScreen (focus/blur)
    useEffect(() => {
        const off = subscribeNotificationOpen((open) => {
            console.log('[HomeScreen] notification-open ->', open);
            setIsNotificationsOpen(!!open);
        });
        return () => off && off();
    }, []);

    // Listen for download changes to force re-render of BookCards
    useEffect(() => {
        const handler = (payload) => {
            // Force re-render of all BookCard instances when a download changes
            setDownloadChangeKey(prev => prev + 1);
        };
        const sub = DeviceEventEmitter.addListener('downloads:changed', handler);
        return () => sub && sub.remove && sub.remove();
    }, []);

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
        lastDocRef.current = null;
        setRecentBooks([]);
        setHasMore(true);

        // Load initial books - no genre filter to avoid composite index
        const loadInitialBooks = async () => {
            try {
                const q = query(
                    booksRef,
                    orderBy('createdAt', 'desc'),
                    limit(PAGE_SIZE * 5) // Load 100 to show more other books upfront
                );

                const snap = await getDocs(q);
                if (snap.docs.length > 0) {
                    let allBooks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                    let personalizedBooks = [];
                    let otherBooks = [];

                    // Separate personalized vs other books
                    if (userCategories.length > 0) {
                        personalizedBooks = allBooks.filter(book =>
                            userCategories.includes(book.genre)
                        );
                        otherBooks = allBooks.filter(book =>
                            !userCategories.includes(book.genre)
                        );
                    } else {
                        personalizedBooks = allBooks;
                    }

                    setRecentBooks(personalizedBooks.slice(0, PAGE_SIZE));
                    // Show all other (non-personalized) books in Explore More
                    setAllOtherBooks(otherBooks);
                    lastDocRef.current = snap.docs[snap.docs.length - 1];
                    setHasMore(snap.docs.length === PAGE_SIZE * 5);
                } else {
                    setHasMore(false);
                }
            } catch (e) {
                console.error('Error loading initial books:', e);
                setHasMore(false);
            }
        };

        loadInitialBooks();

        // Subscribe to book deletions to remove them from feed in real-time
        const unsubscribeBooks = onSnapshot(
            collection(db, 'books'),
            (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === 'removed') {
                        const bookId = change.doc.id;
                        setRecentBooks(prev => prev.filter(b => b.id !== bookId));
                        setAllOtherBooks(prev => prev.filter(b => b.id !== bookId));
                    }
                });
            },
            (error) => {
                console.error('Error subscribing to books:', error);
            }
        );

        return () => unsubscribeBooks();
    }, [userCategories]);

    // Load more personalized books when user scrolls to bottom
    const loadMoreBooks = async () => {
        if (loadingMore || !hasMore || !lastDocRef.current) return;

        setLoadingMore(true);
        try {
            const booksRef = collection(db, 'books');
            const q = query(
                booksRef,
                orderBy('createdAt', 'desc'),
                startAfter(lastDocRef.current),
                limit(PAGE_SIZE * 5) // 100 books per pagination batch
            );

            const snap = await getDocs(q);
            if (snap.docs.length > 0) {
                let allNewBooks = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                let newPersonalizedBooks = [];
                let newOtherBooks = [];

                if (userCategories.length > 0) {
                    newPersonalizedBooks = allNewBooks.filter(book =>
                        userCategories.includes(book.genre)
                    );
                    newOtherBooks = allNewBooks.filter(book =>
                        !userCategories.includes(book.genre)
                    );
                } else {
                    newPersonalizedBooks = allNewBooks;
                }

                setRecentBooks(prev => [...prev, ...newPersonalizedBooks.slice(0, PAGE_SIZE)]);
                // Append all newly-fetched 'other' books so Explore More shows everything
                setAllOtherBooks(prev => [...prev, ...newOtherBooks]);
                lastDocRef.current = snap.docs[snap.docs.length - 1];
                setHasMore(snap.docs.length === PAGE_SIZE * 5);
            } else {
                setHasMore(false);
            }
        } catch (e) {
            console.error('Error loading more books:', e);
        } finally {
            setLoadingMore(false);
        }
    };

    /* ---------------- REFRESH ---------------- */
    const onRefresh = () => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 600);
    };

    /* ---------------- RENDER ---------------- */
    const renderItem = ({ item }) => {
        if (!item) return null;
        if (item.type === 'header') {
            return ListHeaderOther();
        }
        return (
            <BookCard
                book={item}
                onPress={() => navigation.navigate('BookDetail', { bookId: item.id })}
            />
        );
    };

    const ListHeader = () => (
        <View />
    );

    const ListHeaderOther = () => (
        userCategories.length > 0 && allOtherBooks.length > 0 ? (
            <View style={styles.section}>
                <Text style={styles.sectionTitle}>Explore More</Text>
            </View>
        ) : null
    );

    return (
        <SafeAreaView style={globalStyles.container} edges={['top']}>
            {/* OFFLINE BANNER */}
            {!isOnline && (
                <View style={styles.offlineBanner}>

                    <Text style={styles.offlineBannerText}>You're offline</Text>

                </View>
            )}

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
                <Text style={styles.appName}>dejavu</Text>

                <View style={styles.headerActions}>
                    <TouchableOpacity
                        style={styles.headerButton}
                        onPress={() => navigation.navigate('Search')}
                    >
                        <Search size={22} color={colors.text} />
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.headerButton} onPress={() => { setNotificationOpen(true); navigation.navigate('Notifications'); }}>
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
                key={downloadChangeKey}
                data={(() => {
                    const list = [];
                    list.push(...recentBooks.map(b => ({ ...b, type: 'personalized' })));
                    if (allOtherBooks && allOtherBooks.length > 0) {
                        list.push({ id: '__explore_more', type: 'header' });
                        list.push(...allOtherBooks.map(b => ({ ...b, type: 'other' })));
                    }
                    return list;
                })()}
                keyExtractor={item => item.id}
                renderItem={({ item }) => renderItem({ item })}
                ListHeaderComponent={ListHeader}
                ListFooterComponent={
                    loadingMore ? (
                        <View style={{ padding: 20, alignItems: 'center' }}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : null
                }
                refreshing={refreshing}
                onRefresh={onRefresh}
                onEndReached={loadMoreBooks}
                onEndReachedThreshold={0.5}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{
                    paddingTop: HEADER_HEIGHT + insets.top,
                    paddingBottom: insets.bottom + 80,
                }}
                scrollEventThrottle={16}
                onScroll={e => {
                    const y = e.nativeEvent.contentOffset.y;

                    /* FAB removed: no show/hide logic */

                    handleScroll(y);
                }}
            />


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
        color: c.primary,
    },
    headerActions: {
        flexDirection: 'row',
    },
    headerButton: {
        padding: 8,
        marginLeft: 8,
        borderRadius: 8,
        backgroundColor: c.background,
    },

    offlineBanner: {
        backgroundColor: '#e53935',
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    offlineBannerText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
        flex: 1,
        marginLeft: 8,
    },
    offlineLink: {
        backgroundColor: 'rgba(255, 255, 255, 0.25)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
    },
    offlineLinkText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },

    section: {
        paddingHorizontal: 16,
        marginBottom: 16,
        marginTop: 0,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: c.text,
    },

    badge: {
        position: 'absolute',
        top: -4,
        right: -4,
        backgroundColor: c.primary,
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

// use inside component: const styles = getStyles(colors); // re-evaluated on each render

export default HomeScreen;
