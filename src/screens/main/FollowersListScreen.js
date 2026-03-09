import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'react-native-feather';
import { getFollowers, getFollowing, getUserProfile, followUser, unfollowUser, checkIfFollowing } from '../../firebase/firestore';
import { getCurrentUser } from '../../firebase/auth';
import { avatarFor } from '../../utils/avatar';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';

const FollowersListScreen = ({ route, navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const { userId } = route.params || {}; // Only following list
    const [users, setUsers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [currentUser, setCurrentUser] = useState(getCurrentUser());
    const [userStates, setUserStates] = useState({}); // track follow state for each user

    useEffect(() => {
        const load = async () => {
            try {
                setLoading(true);
                // Fetch following docs and extract UIDs (handle both doc objects and plain id arrays)
                const followResult = await getFollowing(userId);
                let userIds = [];
                if (Array.isArray(followResult) && followResult.length > 0) {
                    if (typeof followResult[0] === 'string') {
                        userIds = followResult;
                    } else {
                        userIds = followResult.map(d => d.followedId || d.userId || d.uid).filter(Boolean);
                    }
                }

                // Fetch profiles and follower/following counts per user
                const userProfiles = await Promise.all(
                    userIds.map(async (uid) => {
                        const profile = await getUserProfile(uid) || {};
                        let followersForUser = [];
                        let followingForUser = [];
                        try {
                            followersForUser = await getFollowers(uid) || [];
                        } catch (e) {
                            followersForUser = [];
                        }
                        try {
                            followingForUser = await getFollowing(uid) || [];
                        } catch (e) {
                            followingForUser = [];
                        }

                        return {
                            uid,
                            ...profile,
                            followerCount: Array.isArray(followersForUser) ? followersForUser.length : 0,
                            followingCount: Array.isArray(followingForUser) ? followingForUser.length : 0,
                        };
                    })
                );

                // Check follow state for each user if viewing someone else's list
                const states = {};
                if (currentUser && currentUser.uid !== userId) {
                    for (const u of userProfiles) {
                        try {
                            const isFollowing = await checkIfFollowing(u.uid, currentUser.uid);
                            states[u.uid] = isFollowing;
                        } catch (e) {
                            states[u.uid] = false;
                        }
                    }
                }

                setUsers(userProfiles);
                setUserStates(states);
                setLoading(false);
            } catch (err) {
                console.error('Error loading following:', err);
                Alert.alert('Error', 'Failed to load list');
                setLoading(false);
            }
        };

        load();
    }, [userId]);

    const toggleFollow = async (targetUserId) => {
        if (!currentUser) {
            Alert.alert('Login Required', 'Please login to follow users');
            return;
        }
        if (currentUser.uid === targetUserId) return;

        try {
            const isFollowing = userStates[targetUserId];
            if (isFollowing) {
                await unfollowUser(targetUserId, currentUser.uid);
            } else {
                await followUser(targetUserId, currentUser.uid);
            }
            setUserStates((prev) => ({ ...prev, [targetUserId]: !isFollowing }));
        } catch (err) {
            Alert.alert('Error', 'Failed to update follow status');
        }
    };

    const renderUserItem = (user) => {
        return (
            <View key={user.uid} style={styles.userItem}>
                <TouchableOpacity
                    style={styles.userContent}
                    onPress={() => navigation.navigate('UserProfile', { userId: user.uid })}
                >
                    <Image source={{ uri: avatarFor(user) }} style={styles.avatar} />
                    <View style={styles.userInfo}>
                        <Text style={styles.userName}>{user.displayName || user.name || 'User'}</Text>
                        <Text style={styles.userEmail}>{(user.followerCount || 0) + ' followers • ' + (user.followingCount || 0) + ' following'}</Text>
                    </View>
                </TouchableOpacity>
            </View>
        );
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Following</Text>
                <View style={{ width: 24 }} />
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
                {loading ? (
                    <Text style={{ textAlign: 'center', marginTop: 20, color: colors.textLight }}>Loading...</Text>
                ) : users.length === 0 ? (
                    <Text style={{ textAlign: 'center', marginTop: 20, color: colors.textLight }}>
                        Not following anyone yet
                    </Text>
                ) : (
                    <View style={styles.usersList}>
                        {users.map((user) => renderUserItem(user))}
                    </View>
                )}
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    usersList: {
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    userItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    userContent: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.border,
        marginRight: 12,
    },
    userInfo: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    userEmail: {
        fontSize: 12,
        color: colors.textLight,
        marginTop: 2,
    },
    followButton: {
        paddingHorizontal: 16,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: colors.primary,
        marginLeft: 12,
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
});

export default FollowersListScreen;
