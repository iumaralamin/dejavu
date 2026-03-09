// src/screens/main/CommunityScreen.js
import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
    FlatList,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    Users,
    TrendingUp,
    Award,
    Star,
    BookOpen,
    MessageCircle,
} from 'react-native-feather';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';

const CommunityScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const topContributors = [
        { id: '1', name: 'Alex Chen', books: 24, likes: 128, avatar: 'https://via.placeholder.com/40' },
        { id: '2', name: 'Sarah Johnson', books: 18, likes: 95, avatar: 'https://via.placeholder.com/40' },
        { id: '3', name: 'Marcus Lee', books: 15, likes: 76, avatar: 'https://via.placeholder.com/40' },
    ];

    const trendingBooks = [
        { id: '1', title: 'The Silent Echo', downloads: 234, likes: 45 },
        { id: '2', title: 'Digital Dreams', downloads: 189, likes: 38 },
        { id: '3', title: 'Memory Lane', downloads: 156, likes: 32 },
    ];

    const communityStats = {
        totalBooks: 1234,
        totalDownloads: 12345,
        activeUsers: 5678,
        booksThisWeek: 42,
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            <ScrollView showsVerticalScrollIndicator={false}>
                {/* Header */}
                <View style={styles.header}>
                    <Users size={32} color={colors.primary} />
                    <Text style={styles.headerTitle}>Community</Text>
                    <Text style={styles.headerSubtitle}>
                        Together we share knowledge
                    </Text>
                </View>

                {/* Stats */}
                <View style={styles.statsContainer}>
                    <View style={styles.statCard}>
                        <BookOpen size={24} color={colors.primary} />
                        <Text style={styles.statNumber}>{communityStats.totalBooks}</Text>
                        <Text style={styles.statLabel}>Free Books</Text>
                    </View>
                    <View style={styles.statCard}>
                        <TrendingUp size={24} color={colors.secondary} />
                        <Text style={styles.statNumber}>{communityStats.totalDownloads}</Text>
                        <Text style={styles.statLabel}>Downloads</Text>
                    </View>
                    <View style={styles.statCard}>
                        <Users size={24} color={colors.accent} />
                        <Text style={styles.statNumber}>{communityStats.activeUsers}</Text>
                        <Text style={styles.statLabel}>Members</Text>
                    </View>
                </View>

                {/* Top Contributors */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Top Contributors</Text>
                        <TouchableOpacity>
                            <Text style={styles.seeAllText}>See all</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.contributorsList}>
                        {topContributors.map((contributor, index) => (
                            <TouchableOpacity
                                key={contributor.id}
                                style={styles.contributorCard}>
                                <View style={styles.contributorRank}>
                                    <Text style={styles.rankNumber}>{index + 1}</Text>
                                </View>
                                <Image
                                    source={{ uri: contributor.avatar }}
                                    style={styles.contributorAvatar}
                                />
                                <View style={styles.contributorInfo}>
                                    <Text style={styles.contributorName}>{contributor.name}</Text>
                                    <View style={styles.contributorStats}>
                                        <View style={styles.contributorStat}>
                                            <BookOpen size={12} color={colors.textLight} />
                                            <Text style={styles.contributorStatText}>{contributor.books} books</Text>
                                        </View>
                                        <View style={styles.contributorStat}>
                                            <Text style={styles.contributorStatText}>{contributor.likes} likes</Text>
                                        </View>
                                    </View>
                                </View>
                                <Award size={20} color={index === 0 ? colors.secondary : colors.textLight} />
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Trending Books */}
                <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>Trending This Week</Text>
                        <TouchableOpacity>
                            <Text style={styles.seeAllText}>See all</Text>
                        </TouchableOpacity>
                    </View>

                    <View style={styles.trendingList}>
                        <FlatList
                            data={trendingBooks}
                            keyExtractor={(item) => item.id}
                            renderItem={({ item }) => (
                                <BookCard
                                    book={{
                                        id: item.id,
                                        title: item.title,
                                        coverImage: item.coverImage,
                                        description: item.description,
                                    }}
                                    onPress={() => navigation.navigate('BookDetail', { bookId: item.id })}
                                />
                            )}
                        />
                    </View>
                </View>

                {/* Community Guidelines */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>Community Guidelines</Text>
                    <View style={styles.guidelinesCard}>
                        <View style={styles.guidelineItem}>
                            <View style={styles.guidelineIcon}>
                                <Text>📚</Text>
                            </View>
                            <View style={styles.guidelineContent}>
                                <Text style={styles.guidelineTitle}>Share Knowledge</Text>
                                <Text style={styles.guidelineText}>
                                    Upload books that educate, inspire, or entertain
                                </Text>
                            </View>
                        </View>

                        <View style={styles.guidelineItem}>
                            <View style={styles.guidelineIcon}>
                                <Text>✅</Text>
                            </View>
                            <View style={styles.guidelineContent}>
                                <Text style={styles.guidelineTitle}>Respect Copyright</Text>
                                <Text style={styles.guidelineText}>
                                    Only share books you have rights to distribute
                                </Text>
                            </View>
                        </View>

                        <View style={styles.guidelineItem}>
                            <View style={styles.guidelineIcon}>
                                <Text>💬</Text>
                            </View>
                            <View style={styles.guidelineContent}>
                                <Text style={styles.guidelineTitle}>Be Kind</Text>
                                <Text style={guidelineText}>
                                    Leave constructive reviews and support authors
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>

                {/* Join Community CTA */}
                <View style={styles.ctaSection}>
                    <View style={styles.ctaCard}>
                        <Users size={40} color={colors.primary} />
                        <Text style={styles.ctaTitle}>Join the Movement</Text>
                        <Text style={styles.ctaText}>
                            Share your first book and become part of our knowledge-sharing community
                        </Text>
                        <TouchableOpacity
                            style={styles.ctaButton}
                            onPress={() => navigation.navigate('UploadTab')}>
                            <Text style={styles.ctaButtonText}>Share a Book</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: {
        alignItems: 'center',
        paddingVertical: 24,
        paddingHorizontal: 16,
    },
    headerTitle: {
        fontSize: 32,
        fontWeight: 'bold',
        color: colors.primary,
        marginTop: 12,
        marginBottom: 8,
    },
    headerSubtitle: {
        fontSize: 16,
        color: colors.textLight,
        textAlign: 'center',
    },
    statsContainer: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        marginBottom: 32,
        marginRight: 12,
    },
    statCard: {
        flex: 1,
        backgroundColor: colors.surface,
        padding: 16,
        borderRadius: 12,
        alignItems: 'center',
    },
    statNumber: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.text,
        marginTop: 8,
        marginBottom: 4,
    },
    statLabel: {
        fontSize: 12,
        color: colors.textLight,
        textAlign: 'center',
    },
    section: {
        paddingHorizontal: 16,
        marginBottom: 32,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 20,
        fontWeight: '600',
        color: colors.text,
    },
    seeAllText: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '500',
    },
    contributorsList: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        overflow: 'hidden',
    },
    contributorCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    contributorRank: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.background,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    rankNumber: {
        fontSize: 14,
        fontWeight: 'bold',
        color: colors.text,
    },
    contributorAvatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.border,
        marginRight: 12,
    },
    contributorInfo: {
        flex: 1,
    },
    contributorName: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 4,
    },
    contributorStats: {
        flexDirection: 'row',
        marginRight: 12,
    },
    contributorStat: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 4,
    },
    contributorStatText: {
        fontSize: 12,
        color: colors.textLight,
    },
    trendingList: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        overflow: 'hidden',
    },
    trendingCard: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 16,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    trendingRank: {
        width: 32,
        height: 32,
        borderRadius: 16,
        backgroundColor: colors.background,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    trendingRankNumber: {
        fontSize: 14,
        fontWeight: 'bold',
        color: colors.text,
    },
    trendingInfo: {
        flex: 1,
    },
    trendingTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 4,
    },
    trendingStats: {
        flexDirection: 'row',
        gap: 12,
    },
    trendingStat: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    trendingStatText: {
        fontSize: 12,
        color: colors.textLight,
    },
    guidelinesCard: {
        backgroundColor: colors.paper,
        borderRadius: 12,
        padding: 16,
        gap: 16,
    },
    guidelineItem: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    guidelineIcon: {
        width: 40,
        height: 40,
        borderRadius: 20,
        backgroundColor: colors.primary + '20',
        justifyContent: 'center',
        alignItems: 'center',
    },
    guidelineContent: {
        flex: 1,
    },
    guidelineTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 2,
    },
    guidelineText: {
        fontSize: 14,
        color: colors.textLight,
        lineHeight: 20,
    },
    ctaSection: {
        paddingHorizontal: 16,
        paddingBottom: 40,
    },
    ctaCard: {
        backgroundColor: colors.primary + '10',
        borderRadius: 16,
        padding: 24,
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.primary + '30',
        borderStyle: 'dashed',
    },
    ctaTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.primary,
        marginTop: 16,
        marginBottom: 8,
        textAlign: 'center',
    },
    ctaText: {
        fontSize: 16,
        color: colors.textLight,
        textAlign: 'center',
        lineHeight: 22,
        marginBottom: 24,
    },
    ctaButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: 32,
        paddingVertical: 12,
        borderRadius: 25,
    },
    ctaButtonText: {
        color: '#fff',
        fontSize: 16,
        fontWeight: '600',
    },
});

export default CommunityScreen;