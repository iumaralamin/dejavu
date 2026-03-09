// src/screens/main/UserProfileScreen.js
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'react-native-feather';
import { collection, query, where, getDocs } from 'firebase/firestore';

import BookCard from '../../components/book/BookCard';
import { avatarFor } from '../../utils/avatar';
import { db } from '../../firebase/config';
import {
    getUserProfile,
    followUser,
    unfollowUser,
    checkIfFollowing,
    getFollowers,
    getFollowing,
} from '../../firebase/firestore';
import { getCurrentUser } from '../../firebase/auth';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { useTheme } from '../../context/ThemeContext';

const PAGE_SIZE = 10;

const UserProfileScreen = ({ route, navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const { mode } = useTheme();

    const userId = route?.params?.userId;
    const currentUser = getCurrentUser();

    const [profileUser, setProfileUser] = useState(null);
    const [uploads, setUploads] = useState([]);
    const [loading, setLoading] = useState(true);

    const [isFollowing, setIsFollowing] = useState(false);
    const [followLoading, setFollowLoading] = useState(false);
    const [followerCount, setFollowerCount] = useState(0);
    const [followingCount, setFollowingCount] = useState(0);

    // Hide tab bar
    useEffect(() => {
        const parent = navigation.getParent?.();
        parent?.setOptions?.({ tabBarStyle: { display: 'none' } });
        return () => {
            const isDark = mode === 'dark';
            parent?.setOptions?.(
                {
                    tabBarStyle: {
                        backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF',
                        borderTopColor: isDark ? '#2A2A2A' : '#E5E7EB',
                        borderTopWidth: 1,
                        height: 60,
                        paddingBottom: 8,
                        paddingTop: 8,
                    },
                }
            );
        };
    }, [navigation, mode]);

    const displayName = useCallback((p) => {
        if (!p) return '';
        return (
            p.displayName ||
            p.name ||
            p.fullName ||
            p.username ||
            (p.email ? p.email.split('@')[0] : 'User')
        );
    }, []);

    const loadCounts = async (uid) => {
        const [followers, following] = await Promise.all([
            getFollowers(uid),
            getFollowing(uid),
        ]);
        setFollowerCount(followers.length);
        setFollowingCount(following.length);
    };

    const loadBooks = async (uid, loadMore = false) => {
        if (!uid) {
            console.warn('loadBooks called with no uid');
            return;
        }

        setLoading(true);

        try {
            const booksRef = collection(db, 'books');
            const q = query(
                booksRef,
                where('uploaderId', '==', uid)
            );

            const snap = await getDocs(q);
            console.log('Books query result:', snap.docs.length, 'books');
            let allBooks = snap.docs.map(d => ({ id: d.id, ...d.data() }));

            // Sort by createdAt descending (newest first)
            allBooks.sort((a, b) => {
                const aTime = a.createdAt?.toMillis?.() || a.createdAt || 0;
                const bTime = b.createdAt?.toMillis?.() || b.createdAt || 0;
                return bTime - aTime;
            });

            console.log('Setting uploads to:', allBooks.length, 'books');
            setUploads(allBooks);
        } catch (e) {
            console.error('Error loading books:', e);
        } finally {
            setLoading(false);
        }
    };

    const loadProfile = useCallback(async () => {
        if (!userId) return;

        try {
            setLoading(true);

            const profile = await getUserProfile(userId);
            console.log('Profile loaded:', profile);
            setProfileUser(profile ? { ...profile, uid: userId } : null);

            await loadCounts(userId);
            await loadBooks(userId);
        } catch (e) {
            console.error('Error loading profile:', e);
        } finally {
            setLoading(false);
        }
    }, [userId]);

    useEffect(() => {
        loadProfile();
    }, [loadProfile]);

    useEffect(() => {
        if (!currentUser || currentUser.uid === userId) return;

        checkIfFollowing(userId, currentUser.uid)
            .then(res => setIsFollowing(!!res))
            .catch(() => setIsFollowing(false));
    }, [userId, currentUser]);

    const toggleFollow = async () => {
        if (!currentUser || !userId) return;

        setFollowLoading(true);
        try {
            if (isFollowing) {
                await unfollowUser(userId, currentUser.uid);
                setFollowerCount(c => c - 1);
            } else {
                await followUser(userId, currentUser.uid);
                setFollowerCount(c => c + 1);
            }
            setIsFollowing(!isFollowing);
        } catch (e) {
            console.error('Follow toggle error:', e);
        } finally {
            setFollowLoading(false);
        }
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={navigation.goBack}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>

                <Text style={styles.headerTitle} numberOfLines={1}>
                    {displayName(profileUser)}
                </Text>

                {currentUser?.uid !== userId && (
                    <TouchableOpacity
                        style={[
                            styles.followButton,
                            isFollowing && styles.followingButton,
                        ]}
                        onPress={toggleFollow}
                        disabled={followLoading}
                    >
                        <Text
                            style={[
                                styles.followButtonText,
                                isFollowing && styles.followingButtonText,
                            ]}
                        >
                            {followLoading ? '...' : isFollowing ? 'Following' : 'Follow'}
                        </Text>
                    </TouchableOpacity>
                )}
            </View>

            <FlatList
                data={uploads}
                keyExtractor={item => item.id}
                ListHeaderComponent={
                    profileUser && (
                        <View style={styles.profileSection}>
                            <Image source={{ uri: avatarFor(profileUser) }} style={styles.avatar} />
                            <Text style={styles.userName}>{displayName(profileUser)}</Text>
                            {!!profileUser?.bio && (
                                <Text style={styles.userBio}>{profileUser.bio}</Text>
                            )}

                            <View style={styles.statsRow}>
                                <View style={styles.statItem}>
                                    <Text style={styles.statValue}>{followerCount}</Text>
                                    <Text style={styles.statLabel}>Followers</Text>
                                </View>
                                <View style={styles.statItem}>
                                    <Text style={styles.statValue}>{followingCount}</Text>
                                    <Text style={styles.statLabel}>Following</Text>
                                </View>
                            </View>

                            <Text style={styles.sectionTitle}>Books</Text>
                        </View>
                    )
                }
                renderItem={({ item }) => (
                    <BookCard
                        book={item}
                        onPress={() =>
                            navigation.navigate('BookDetail', { bookId: item.id })
                        }
                    />
                )}
                ListEmptyComponent={
                    !loading && (
                        <View style={styles.emptyContainer}>
                            <Text style={{ color: colors.textLight }}>
                                No books yet.
                            </Text>
                        </View>
                    )
                }
            />
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: {
        paddingHorizontal: 16,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    headerTitle: {
        flex: 1,
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    followButton: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        borderRadius: 20,
        backgroundColor: colors.primary,
    },
    followingButton: {
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
    },
    followButtonText: {
        fontSize: 12,
        fontWeight: '600',
        color: '#fff',
    },
    followingButtonText: {
        color: colors.text,
    },
    profileSection: {
        paddingHorizontal: 16,
        paddingBottom: 16,
    },
    avatar: {
        width: 100,
        height: 100,
        borderRadius: 50,
        alignSelf: 'center',
        marginBottom: 12,
    },
    userName: {
        fontSize: 22,
        fontWeight: '700',
        textAlign: 'center',
        color: colors.text,
    },
    userBio: {
        fontSize: 14,
        textAlign: 'center',
        color: colors.textLight,
        marginTop: 6,
    },
    statsRow: {
        flexDirection: 'row',
        justifyContent: 'center',
        gap: 32,
        marginTop: 12,
    },
    statItem: { alignItems: 'center' },
    statValue: {
        fontSize: 16,
        fontWeight: '700',
        color: colors.text,
    },
    statLabel: {
        fontSize: 12,
        color: colors.textLight,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
        marginTop: 16,
        marginBottom: 0,
        paddingHorizontal: 16,
        marginLeft: -16,
    },
    emptyContainer: {
        padding: 40,
        alignItems: 'center',
    },
    loadingMore: {
        padding: 16,
        alignItems: 'center',
    },
});

export default UserProfileScreen;
