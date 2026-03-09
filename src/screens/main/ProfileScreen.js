import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    Alert,
    RefreshControl,
    FlatList,
    ActivityIndicator,
    Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Settings, Edit, ArrowLeft } from 'react-native-feather';
import BookCard from '../../components/book/BookCard';
import { db } from '../../firebase/config';
import { collection, query, where, onSnapshot, startAfter, limit, getDocs } from 'firebase/firestore';
import Button from '../../components/common/Button';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { getCurrentUser, onAuthChange } from '../../firebase/auth';
import { getUserProfile, getFollowers, getFollowing, followUser, unfollowUser, checkIfFollowing, deleteBook } from '../../firebase/firestore';
import Dropdown from '../../components/common/Dropdown';
import { avatarFor } from '../../utils/avatar';
import { Dimensions } from 'react-native';
import { BookOpen, Info, Trash2 } from 'react-native-feather';

const ProfileScreen = ({ route, navigation }) => {
    // ensure re-render on theme change
    useGlobalStyles();
    const styles = getStyles(colors);
    const viewingUserId = route?.params?.userId || null;

    const [currentUser, setCurrentUser] = useState(getCurrentUser());
    const [profileUser, setProfileUser] = useState(null);
    const [uploads, setUploads] = useState([]);
    const [uploadsLoading, setUploadsLoading] = useState(true);
    const [followerCount, setFollowerCount] = useState(0);
    const [followingCount, setFollowingCount] = useState(0);
    const [isSubscribed, setIsSubscribed] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [hasMore, setHasMore] = useState(true);
    const [scrollOffset, setScrollOffset] = useState(0);
    const animatedAvatarScale = new Animated.Value(0);
    const animatedAvatarOpacity = new Animated.Value(0);
    const PAGE_SIZE = 20;
    const DOWNLOAD_COST = 3;

    useEffect(() => {
        const unsub = onAuthChange((u) => setCurrentUser(u));
        return () => unsub && unsub();
    }, []);

    useEffect(() => {
        let unsubBooks = null;
        let cancelled = false;

        const load = async () => {
            setUploadsLoading(true);
            setUploads([]);
            setHasMore(true);

            try {
                const targetUid = viewingUserId || (currentUser && currentUser.uid) || null;
                if (!targetUid) {
                    setProfileUser(null);
                    setUploads([]);
                    setUploadsLoading(false);
                    setFollowerCount(0);
                    setFollowingCount(0);
                    setIsSubscribed(false);
                    return;
                }

                const profile = await getUserProfile(targetUid);
                if (cancelled) return;
                setProfileUser(profile ? { ...profile, uid: targetUid } : { uid: targetUid });

                // Load initial books with pagination
                const booksRef = collection(db, 'books');
                const q = query(booksRef, where('uploaderId', '==', targetUid));
                const snap = await getDocs(q);

                let docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
                // Sort by createdAt descending (newest first)
                docs.sort((a, b) => {
                    const aTime = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : a.createdAt || 0;
                    const bTime = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : b.createdAt || 0;
                    return bTime - aTime;
                });
                if (!cancelled) {
                    setUploads(docs.slice(0, PAGE_SIZE));
                    setHasMore(docs.length > PAGE_SIZE);
                    setUploadsLoading(false);
                }

                try {
                    const followers = await getFollowers(targetUid);
                    const following = await getFollowing(targetUid);
                    if (!cancelled) {
                        setFollowerCount(followers.length || 0);
                        setFollowingCount(following.length || 0);
                    }
                } catch (e) {
                    // ignore
                }

                if (currentUser && currentUser.uid && currentUser.uid !== targetUid) {
                    try {
                        const subscribed = await checkIfFollowing(targetUid, currentUser.uid);
                        if (!cancelled) setIsSubscribed(!!subscribed);
                    } catch (e) {
                        if (!cancelled) setIsSubscribed(false);
                    }
                } else {
                    if (!cancelled) setIsSubscribed(false);
                }
            } catch (err) {
                console.error('Error loading profile:', err);
                if (!cancelled) setUploadsLoading(false);
            }
        };

        load();

        return () => {
            cancelled = true;
            if (unsubBooks) unsubBooks();
        };
    }, [viewingUserId, currentUser]);

    const isOwnProfile = !!(currentUser && profileUser && currentUser.uid === profileUser.uid);
    const [menuVisible, setMenuVisible] = useState(false);
    const [menuBook, setMenuBook] = useState(null);
    const [menuAnchor, setMenuAnchor] = useState(null);
    const screenWidth = Dimensions.get('window').width;

    const handleRefresh = async () => {
        setRefreshing(true);
        setUploads([]);
        setHasMore(true);

        try {
            const targetUid = viewingUserId || (currentUser && currentUser.uid) || null;
            if (!targetUid) {
                setRefreshing(false);
                return;
            }

            const profile = await getUserProfile(targetUid);
            setProfileUser(profile ? { ...profile, uid: targetUid } : { uid: targetUid });

            const followers = await getFollowers(targetUid);
            const following = await getFollowing(targetUid);
            setFollowerCount(followers.length || 0);
            setFollowingCount(following.length || 0);

            if (currentUser && currentUser.uid && currentUser.uid !== targetUid) {
                const subscribed = await checkIfFollowing(targetUid, currentUser.uid);
                setIsSubscribed(!!subscribed);
            }

            // Reload initial books
            const booksRef = collection(db, 'books');
            const q = query(booksRef, where('uploaderId', '==', targetUid), limit(PAGE_SIZE));
            const snap = await getDocs(q);
            let docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            // Sort by createdAt descending (newest first)
            docs.sort((a, b) => {
                const aTime = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : a.createdAt || 0;
                const bTime = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : b.createdAt || 0;
                return bTime - aTime;
            });
            setUploads(docs.slice(0, PAGE_SIZE));
            setHasMore(docs.length > PAGE_SIZE);
        } catch (err) {
            console.error('Error refreshing profile:', err);
        } finally {
            setRefreshing(false);
        }
    };

    const loadMoreBooks = async () => {
        if (loadingMore || !hasMore) return;

        const targetUid = viewingUserId || (currentUser && currentUser.uid) || null;
        if (!targetUid) return;

        setLoadingMore(true);
        try {
            const booksRef = collection(db, 'books');
            const q = query(booksRef, where('uploaderId', '==', targetUid));
            const snap = await getDocs(q);

            let docs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
            // Sort by createdAt descending (newest first)
            docs.sort((a, b) => {
                const aTime = a.createdAt && a.createdAt.toMillis ? a.createdAt.toMillis() : a.createdAt || 0;
                const bTime = b.createdAt && b.createdAt.toMillis ? b.createdAt.toMillis() : b.createdAt || 0;
                return bTime - aTime;
            });

            const newIndex = uploads.length + PAGE_SIZE;
            setUploads(docs.slice(0, newIndex));
            setHasMore(docs.length > newIndex);
        } catch (e) {
            console.error('Error loading more books', e);
        } finally {
            setLoadingMore(false);
        }
    };



    const toggleFollow = async () => {
        if (!currentUser) {
            Alert.alert('Login Required', 'Please login to follow');
            return;
        }
        const followerId = currentUser.uid;
        const followedId = profileUser?.uid;
        if (!followedId || followerId === followedId) return;
        try {
            if (isSubscribed) {
                await unfollowUser(followedId, followerId);
                setIsSubscribed(false);
                setFollowerCount((c) => Math.max(0, c - 1));
            } else {
                await followUser(followedId, followerId);
                setIsSubscribed(true);
                setFollowerCount((c) => c + 1);
            }
        } catch (e) {
            Alert.alert('Error', 'Failed to update subscription');
        }
    };

    const stats = [
        { label: 'Books', value: uploads.length || 0 },
        { label: 'Followers', value: followerCount },
        { label: 'Following', value: followingCount },
    ];



    const formatRelativeTime = (date) => {
        if (!date) return '—';
        const now = Date.now();
        const diffSec = Math.floor((now - date.getTime()) / 1000);

        if (diffSec < 5) return 'just now';
        if (diffSec < 60) return `${diffSec} sec ago`;
        if (diffSec < 3600) return `${Math.floor(diffSec / 60)} min ago`;
        if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} hr ago`;
        if (diffSec < 7 * 86400) return `${Math.floor(diffSec / 86400)} d ago`;

        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const m = months[date.getMonth()];
        const day = date.getDate();
        const year = date.getFullYear();
        const currentYear = new Date().getFullYear();
        if (year === currentYear) return `${m} ${day}`;
        return `${m} ${day}, ${year}`;
    };

    const getRegistrationDate = () => {
        if (!profileUser?.createdAt) return '—';
        let dateObj = null;
        try {
            if (typeof profileUser.createdAt.toDate === 'function') {
                dateObj = profileUser.createdAt.toDate();
            } else if (typeof profileUser.createdAt === 'number') {
                const timestamp = profileUser.createdAt;
                dateObj = new Date(timestamp > 100000000 ? timestamp : timestamp * 1000);
            } else if (typeof profileUser.createdAt === 'string') {
                dateObj = new Date(profileUser.createdAt);
            }
            return dateObj && !isNaN(dateObj.getTime()) ? formatRelativeTime(dateObj) : '—';
        } catch (e) {
            console.warn('Error formatting registration date:', e);
            return '—';
        }
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            {/* Sticky Header with Settings Icon & Profile Avatar */}
            <View style={styles.stickyHeader}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <Animated.Image
                        source={{ uri: avatarFor(profileUser) }}
                        style={[
                            styles.smallAvatar,
                            {
                                opacity: animatedAvatarOpacity,
                                transform: [{
                                    scale: animatedAvatarScale.interpolate({
                                        inputRange: [0, 1],
                                        outputRange: [0.5, 1],
                                    })
                                }],
                            }
                        ]}
                    />
                    <Animated.Text
                        style={[
                            styles.headerUserName,
                            { opacity: animatedAvatarOpacity }
                        ]}
                        numberOfLines={1}
                    >
                        {profileUser?.displayName || profileUser?.name || 'Profile'}
                    </Animated.Text>
                </View>
                {isOwnProfile ? (
                    <TouchableOpacity style={styles.settingsButton} onPress={() => navigation.navigate('Settings')}>
                        <Settings size={24} color={colors.text} />
                    </TouchableOpacity>
                ) : null}
            </View>

            <FlatList
                data={uploads}
                keyExtractor={item => item.id}
                onEndReached={() => loadMoreBooks()}
                onEndReachedThreshold={0.3}
                onScroll={(e) => {
                    const offset = e.nativeEvent.contentOffset.y;
                    setScrollOffset(offset);

                    // Animate avatar appearance based on scroll
                    const progress = Math.min(offset / 100, 1);
                    Animated.parallel([
                        Animated.timing(animatedAvatarScale, {
                            toValue: progress,
                            duration: 0,
                            useNativeDriver: false,
                        }),
                        Animated.timing(animatedAvatarOpacity, {
                            toValue: progress,
                            duration: 0,
                            useNativeDriver: false,
                        }),
                    ]).start();
                }}
                scrollEventThrottle={16}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefresh}
                        tintColor={colors.primary}
                    />
                }
                ListHeaderComponent={() => (
                    <View>
                        <View style={styles.profileSection}>
                            <View style={styles.avatarContainer}>
                                <Image source={{ uri: avatarFor(profileUser) }} style={styles.avatar} />
                            </View>

                            <Text style={styles.userName}>{profileUser?.displayName || profileUser?.name || 'Reader'}</Text>
                            {profileUser?.bio && <Text style={styles.bioText}>{profileUser.bio}</Text>}

                            {isOwnProfile ? (
                                <TouchableOpacity style={styles.editProfileButton} onPress={() => navigation.navigate('EditProfile')}>
                                    <Edit size={16} color={colors.primary} />
                                    <Text style={styles.editProfileText}>Edit Profile</Text>
                                </TouchableOpacity>
                            ) : (
                                <TouchableOpacity style={styles.editProfileButton} onPress={toggleFollow}>
                                    <Text style={styles.editProfileText}>{isSubscribed ? 'Following' : 'Follow'}</Text>
                                </TouchableOpacity>
                            )}
                        </View>

                        <View style={styles.infoSection}>
                            <View style={styles.infoItem}>
                                <Text style={styles.infoLabel}>Member since:</Text>
                                <Text style={styles.infoValue}>{getRegistrationDate()}</Text>
                            </View>
                        </View>

                        <View style={styles.statsSection}>
                            <Text style={styles.sectionTitle}>{isOwnProfile ? 'Your Stats' : 'Stats'}</Text>
                            <View style={styles.statsGrid}>
                                {stats.map((stat, index) => (
                                    <TouchableOpacity
                                        key={index}
                                        style={styles.statCard}
                                        onPress={() => {
                                            if (index === 1) {
                                                navigation.navigate('FollowersList', { userId: profileUser?.uid, listType: 'followers' });
                                            } else if (index === 2) {
                                                navigation.navigate('FollowersList', { userId: profileUser?.uid, listType: 'following' });
                                            }
                                        }}
                                    >
                                        <Text style={styles.statValue}>{stat.value}</Text>
                                        <Text style={styles.statLabel}>{stat.label}</Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>

                        {/* Download Score Section - Moved Above Books */}
                        {isOwnProfile && (
                            <View style={styles.downloadScoreSection}>
                                <Text style={styles.sectionTitle}>Download Score</Text>
                                <View style={styles.downloadScoreGrid}>
                                    <View style={styles.downloadScoreCard}>
                                        <Text style={styles.downloadScoreValue}>{profileUser?.downloadCredits || 0}</Text>
                                        <Text style={styles.downloadScoreLabel}>Current Score</Text>
                                    </View>
                                    <View style={styles.downloadScoreCard}>
                                        <Text style={styles.downloadScoreValue}>
                                            {Math.floor((profileUser?.downloadCredits || 0) / DOWNLOAD_COST)}
                                        </Text>
                                        <Text style={styles.downloadScoreLabel}>Can Download</Text>
                                    </View>
                                    <View style={styles.downloadScoreCard}>
                                        <Text style={styles.downloadScoreValue}>
                                            {DOWNLOAD_COST - ((profileUser?.downloadCredits || 0) % DOWNLOAD_COST)}
                                        </Text>
                                        <Text style={styles.downloadScoreLabel}>to Next</Text>
                                    </View>
                                </View>
                            </View>
                        )}

                        <View style={[styles.statsSection, { marginTop: 0 }]}>
                            <Text style={styles.sectionTitle}>{isOwnProfile ? 'My Books' : 'Books'}</Text>
                        </View>
                    </View>
                )}
                renderItem={({ item: b }) => (
                    <BookCard
                        key={b.id}
                        book={b}
                        onPress={() => navigation.navigate('BookDetail', { bookId: b.id })}
                        onMenu={(book, anchor) => { setMenuBook(book); setMenuAnchor(anchor); setMenuVisible(true); }}
                        onDelete={(id) => setUploads((prev) => prev.filter(x => x.id !== id))}
                    />
                )}
                ListEmptyComponent={
                    !uploadsLoading && (
                        <View style={styles.emptyContainer}>
                            <Text style={{ color: colors.textLight, paddingHorizontal: 16 }}>
                                {isOwnProfile ? "You haven't shared any books yet." : 'No books yet.'}
                            </Text>
                        </View>
                    )
                }
                ListFooterComponent={
                    loadingMore && (
                        <View style={styles.loadingMore}>
                            <ActivityIndicator size="small" color={colors.primary} />
                        </View>
                    )
                }
                scrollIndicatorInsets={{ right: 1 }}
            />
            <Dropdown visible={menuVisible} onClose={() => { setMenuVisible(false); setMenuBook(null); setMenuAnchor(null); }} menuStyle={
                menuAnchor ? (function () {
                    const menuWidth = 56;
                    const leftCandidate = menuAnchor.x + menuAnchor.width - menuWidth;
                    const left = Math.min(Math.max(8, leftCandidate), Math.max(8, screenWidth - menuWidth - 8));
                    const top = menuAnchor.y + menuAnchor.height + 6;
                    return { top, left };
                })() : {}
            }>
                {menuBook && (
                    <>
                        <TouchableOpacity style={styles.dropdownIconButton} onPress={async () => {
                            const url = menuBook.bookUrl || menuBook.fileUrl || (menuBook.file && (menuBook.file.url || menuBook.file)) || null;
                            setMenuVisible(false);
                            if (url) {
                                // Open in-app PDF viewer
                                navigation.navigate('PDFViewer', {
                                    bookUrl: url,
                                    bookTitle: menuBook.title || 'PDF',
                                });
                            } else {
                                navigation.navigate('BookDetail', { bookId: menuBook.id });
                            }
                        }}>
                            <BookOpen size={18} color={colors.text} />
                        </TouchableOpacity>

                        <TouchableOpacity style={styles.dropdownIconButton} onPress={() => { setMenuVisible(false); navigation.navigate('BookDetail', { bookId: menuBook.id }); }}>
                            <Info size={18} color={colors.text} />
                        </TouchableOpacity>

                        {currentUser?.uid === menuBook?.uploaderId && (
                            <TouchableOpacity style={styles.dropdownIconButton} onPress={() => {
                                setMenuVisible(false);
                                Alert.alert('Confirm Delete', 'Are you sure you want to delete this book?', [
                                    { text: 'Cancel', style: 'cancel' },
                                    {
                                        text: 'Delete', style: 'destructive', onPress: async () => {
                                            try {
                                                const resp = await deleteBook(menuBook.id, currentUser?.uid);
                                                setMenuVisible(false);
                                                setMenuBook(null);
                                                setMenuAnchor(null);
                                                if (resp && resp.success) {
                                                    setUploads((prev) => prev.filter((x) => x.id !== menuBook.id));
                                                    Alert.alert('Deleted', 'Book was deleted');
                                                } else {
                                                    Alert.alert('Error', resp?.error || 'Failed to delete book');
                                                }
                                            } catch (e) {
                                                console.error('Delete book error', e);
                                                Alert.alert('Error', 'Failed to delete book');
                                                setMenuVisible(false);
                                                setMenuBook(null);
                                                setMenuAnchor(null);
                                            }
                                        }
                                    }
                                ]);
                            }}>
                                <Trash2 size={18} color={colors.error} />
                            </TouchableOpacity>
                        )}
                    </>
                )}
            </Dropdown>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    stickyHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12, backgroundColor: colors.surface, zIndex: 1000 },
    backButton: { padding: 8, marginRight: 8 },
    smallAvatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.border },
    headerUserName: { fontSize: 16, fontWeight: '600', color: colors.text, flex: 1 },
    header: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, paddingVertical: 12 },
    settingsButton: { padding: 8 },
    profileSection: { alignItems: 'center', paddingHorizontal: 16, marginBottom: 24 },
    avatarContainer: { position: 'relative', marginBottom: 16 },
    avatar: { width: 100, height: 100, borderRadius: 50, backgroundColor: colors.border },
    editAvatarButton: { position: 'absolute', bottom: 0, right: 0, backgroundColor: colors.primary, width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 3, borderColor: colors.surface },
    userName: { fontSize: 24, fontWeight: 'bold', color: colors.text, marginBottom: 4 },
    userEmail: { fontSize: 16, color: colors.textLight, marginBottom: 16 },
    editProfileButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.primary + '15', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
    editProfileText: { fontSize: 14, fontWeight: '500', color: colors.primary, marginLeft: 8 },
    bioText: { fontSize: 14, color: colors.textLight, marginTop: 8, lineHeight: 20 },
    infoSection: { backgroundColor: colors.surface, marginHorizontal: 16, padding: 16, borderRadius: 12, marginBottom: 24 },
    infoItem: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
    infoLabel: { fontSize: 14, color: colors.textLight, marginLeft: 0, marginRight: 8, flex: 1 },
    infoValue: { fontSize: 14, fontWeight: '500', color: colors.text },
    statsSection: { paddingHorizontal: 16, marginBottom: 24 },
    sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.text, marginBottom: 16 },
    statsGrid: { flexDirection: 'row', justifyContent: 'space-between' },
    statCard: { flex: 1, backgroundColor: colors.surface, padding: 12, borderRadius: 12, alignItems: 'center', marginHorizontal: 4 },
    statIcon: { marginBottom: 8 },
    statValue: { fontSize: 20, fontWeight: 'bold', color: colors.text, marginBottom: 2 },
    statLabel: { fontSize: 12, color: colors.textLight },
    downloadScoreSection: {
        paddingHorizontal: 16,
        marginBottom: 24,
        marginTop: 24,
    },
    downloadScoreGrid: {
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    downloadScoreCard: {
        flex: 1,
        backgroundColor: colors.surface,
        padding: 12,
        borderRadius: 12,
        alignItems: 'center',
        marginHorizontal: 4,
    },
    downloadScoreValue: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.primary,
        marginBottom: 2,
    },
    downloadScoreLabel: {
        fontSize: 12,
        color: colors.textLight,
        textAlign: 'center',
    },
    menuSection: { paddingHorizontal: 16, marginBottom: 24 },
    menuList: { backgroundColor: colors.surface, borderRadius: 12, overflow: 'hidden' },
    dropdownIconButton: { padding: 12 },
    menuItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16, paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.border },
    menuIcon: { marginRight: 12 },
    menuLabel: { flex: 1, fontSize: 16, color: colors.text },
    menuArrow: { fontSize: 20, color: colors.textLight },
    logoutSection: { paddingHorizontal: 16, marginBottom: 24 },
    logoutButton: { borderColor: colors.error },
    appInfo: { alignItems: 'center', paddingBottom: 40 },
    appName: { fontSize: 14, color: colors.textLight },
    emptyContainer: { padding: 40, alignItems: 'center' },
    loadingMore: { padding: 16, alignItems: 'center' },
});

export default ProfileScreen;