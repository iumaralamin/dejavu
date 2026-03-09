import React, { useEffect, useState } from 'react';
import {
    View,
    Text,
    FlatList,
    TouchableOpacity,
    Image,
    StyleSheet,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'react-native-feather';
import { getCurrentUser, onAuthChange } from '../../firebase/auth';
import {
    subscribeNotifications,
    markAllNotificationsRead,
} from '../../firebase/firestore';
import colors from '../../styles/colors';
import { useGlobalStyles } from '../../styles/global';
import { setNotificationOpen } from '../../utils/notificationBadge';
import avatarFor from '../../utils/avatar';
import { useTheme } from '../../context/ThemeContext';

const NotificationsScreen = ({ navigation }) => {
    // theme re-render bridge
    useGlobalStyles();
    const styles = getStyles(colors);
    const { mode } = useTheme();

    const [notifications, setNotifications] = useState([]);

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

    useEffect(() => {
        let unsubNotifications = null;
        const off = onAuthChange((user) => {
            if (!user) {
                setNotifications([]);
                if (unsubNotifications) unsubNotifications();
                return;
            }
            unsubNotifications = subscribeNotifications(user.uid, setNotifications);
        });

        return () => {
            if (unsubNotifications) unsubNotifications();
            if (off) off();
        };
    }, []);

    useEffect(() => {
        const onFocus = async () => {
            setNotificationOpen(true);
            const user = getCurrentUser();
            if (user) await markAllNotificationsRead(user.uid);
        };

        const onBlur = () => setNotificationOpen(false);

        const f = navigation.addListener('focus', onFocus);
        const b = navigation.addListener('blur', onBlur);

        return () => {
            f();
            b();
            setNotificationOpen(false);
        };
    }, [navigation]);

    const handlePress = (item) => {
        if (item.bookId && item.reviewId) {
            navigation.navigate('BookDetail', {
                bookId: item.bookId,
                scrollToReviewId: item.reviewId,
            });
            return;
        }
        if (item.bookId) {
            navigation.navigate('BookDetail', { bookId: item.bookId });
            return;
        }
        if (item.fromUserId) {
            navigation.navigate('UserProfile', { userId: item.fromUserId });
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* HEADER */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <ArrowLeft size={22} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Notifications</Text>
                <View style={{ width: 32 }} />
            </View>

            {/* LIST */}
            <FlatList
                data={notifications}
                keyExtractor={(i) => i.id}
                contentContainerStyle={{ paddingBottom: 24 }}
                renderItem={({ item }) => {
                    const isUnread = !item.read;

                    // Special layout for welcome notifications: center and span full width
                    if (item.type === 'welcome') {
                        return (
                            <TouchableOpacity
                                activeOpacity={0.8}
                                style={[styles.row, styles.welcomeRow, isUnread && styles.unreadRow]}
                                onPress={() => { /* no-op for welcome */ }}
                            >
                                <View style={{ flex: 1, alignItems: 'flex-start' }}>
                                    <Text style={[styles.title, styles.welcomeTitle]}>{item.title}</Text>
                                    {item.body ? (
                                        <Text style={[styles.body, styles.welcomeBody]}>{item.body}</Text>
                                    ) : null}
                                </View>
                            </TouchableOpacity>
                        );
                    }

                    return (
                        <TouchableOpacity
                            activeOpacity={0.7}
                            onPress={() => handlePress(item)}
                            style={[
                                styles.row,
                                isUnread && styles.unreadRow,
                            ]}
                        >
                            {/* unread indicator */}
                            {isUnread && <View style={styles.unreadDot} />}

                            {/* avatar (hide for welcome notifications) */}
                            <Image source={{ uri: avatarFor(item.fromAvatar) }} style={styles.avatar} />

                            {/* content */}
                            <View style={styles.content}>
                                <Text
                                    style={[
                                        styles.title,
                                        isUnread && styles.unreadTitle,
                                    ]}
                                    numberOfLines={2}
                                >
                                    {item.title ||
                                        (item.fromDisplayName
                                            ? `${item.fromDisplayName} commented`
                                            : 'Notification')}
                                </Text>

                                {item.body ? (
                                    <Text style={styles.body}>
                                        {item.body}
                                    </Text>
                                ) : null}

                                {item.bookTitle ? (
                                    <Text style={styles.meta} numberOfLines={1}>
                                        {item.bookTitle}
                                    </Text>
                                ) : null}
                            </View>
                        </TouchableOpacity>
                    );
                }}
                ListEmptyComponent={() => (
                    <View style={styles.empty}>
                        <Text style={styles.emptyText}>No notifications yet</Text>
                    </View>
                )}
            />
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: c.surface,
    },

    /* header */
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        backgroundColor: c.surface,
    },
    backButton: {
        padding: 6,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: c.text,
    },

    /* rows */
    row: {
        flexDirection: 'row',
        paddingVertical: 14,
        paddingHorizontal: 16,
        alignItems: 'flex-start',
        borderBottomWidth: 1,
        borderBottomColor: c.border,
        backgroundColor: c.surface,
    },
    unreadRow: {
        backgroundColor: '#ffffff',
    },
    unreadDot: {
        width: 6,
        height: 6,
        borderRadius: 3,
        backgroundColor: c.primary,
        marginTop: 22,
        marginRight: 10,
    },

    avatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        marginRight: 12,
    },
    placeholderAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        marginRight: 12,
        backgroundColor: c.border,
    },
    emptyAvatar: {
        width: 44,
        height: 44,
        borderRadius: 22,
        marginRight: 12,
        backgroundColor: 'transparent',
    },

    content: {
        flex: 1,
    },
    title: {
        fontSize: 15,
        fontWeight: '500',
        color: c.text,
    },
    unreadTitle: {
        fontWeight: '700',
    },
    body: {
        fontSize: 14,
        color: c.textLight,
        marginTop: 6,
        lineHeight: 20,
        flexWrap: 'wrap',
    },
    meta: {
        fontSize: 12,
        color: c.textLight,
        marginTop: 6,
    },

    /* welcome */
    welcomeRow: {
        justifyContent: 'center',
        alignItems: 'center',
        paddingVertical: 20,
    },
    welcomeTitle: {
        fontSize: 16,
        fontWeight: '700',
        textAlign: 'left',
        color: c.text,
        marginBottom: 6,
    },
    welcomeBody: {
        fontSize: 14,
        color: c.textLight,
        textAlign: 'left',
        lineHeight: 20,
    },

    /* empty */
    empty: {
        padding: 48,
        alignItems: 'center',
    },
    emptyText: {
        fontSize: 14,
        color: c.textLight,
    },
});

export default NotificationsScreen;
