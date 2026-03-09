// src/screens/main/MemoriesScreen.js
import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    Calendar,
    BookOpen,
    Quote,
    Clock,
    Share2,
    Filter,
} from 'react-native-feather';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
const MemoriesScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const [memories, setMemories] = useState([
        {
            id: '1',
            bookTitle: 'The Silent Echo',
            bookAuthor: 'Sarah Johnson',
            coverImage: 'https://via.placeholder.com/100x150',
            date: '2024-01-15',
            type: 'highlight',
            content: '"The greatest stories are those that feel familiar, like echoes from a past we never lived."',
            emotion: 'nostalgic',
            likes: 12,
            reviews: 3,
        },
        {
            id: '2',
            bookTitle: 'Digital Dreams',
            bookAuthor: 'Alex Chen',
            coverImage: 'https://via.placeholder.com/100x150',
            date: '2024-01-10',
            type: 'finish',
            content: 'Finished reading! This book reminded me of "The Memory Keeper" from last month.',
            emotion: 'inspired',
            likes: 24,
            reviews: 5,
        },
        {
            id: '3',
            bookTitle: 'Memory Lane',
            bookAuthor: 'Marcus Lee',
            coverImage: 'https://via.placeholder.com/100x150',
            date: '2024-01-05',
            type: 'quote',
            content: 'This passage struck me on second read: "We don\'t remember days, we remember moments."',
            emotion: 'thoughtful',
            likes: 8,
            reviews: 2,
        },
    ]);

    const [activeFilter, setActiveFilter] = useState('all');

    const renderMemoryCard = (memory) => (
        <View key={memory.id} style={styles.memoryCard}>
            <View style={styles.memoryHeader}>
                <View style={styles.bookInfo}>
                    <Image
                        source={{ uri: memory.coverImage }}
                        style={styles.bookCover}
                    />
                    <View>
                        <Text style={styles.bookTitle}>{memory.bookTitle}</Text>
                        <Text style={styles.bookAuthor}>{memory.bookAuthor}</Text>
                    </View>
                </View>

                <View style={styles.dateContainer}>
                    <Calendar size={14} color={colors.textLight} />
                    <Text style={styles.dateText}>{memory.date}</Text>
                </View>
            </View>

            <View style={styles.memoryContent}>
                <View style={styles.quoteIcon}>
                    <Quote size={20} color={colors.primary} />
                </View>
                <Text style={styles.memoryText}>{memory.content}</Text>
            </View>

            <View style={styles.memoryFooter}>
                <View style={styles.emotionBadge}>
                    <Text style={styles.emotionText}>{memory.emotion}</Text>
                </View>

                <View style={styles.memoryActions}>
                    <TouchableOpacity style={styles.actionButton}>
                        <Text style={styles.actionText}>{memory.likes}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.actionButton}>
                        <BookOpen size={18} color={colors.textLight} />
                        <Text style={styles.actionText}>{memory.reviews}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity style={styles.actionButton}>
                        <Share2 size={18} color={colors.textLight} />
                    </TouchableOpacity>
                </View>
            </View>
        </View>
    );

    return (
        <SafeAreaView style={globalStyles.container}>
            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerTitle}>Memories</Text>
                    <Text style={styles.headerSubtitle}>Your reading journey</Text>
                </View>
                <View style={styles.headerRight}>
                    <TouchableOpacity style={styles.headerButton}>
                        <Filter size={20} color={colors.text} />
                    </TouchableOpacity>
                </View>
            </View>

            {/* Stats */}
            <View style={styles.statsContainer}>
                <View style={styles.statCard}>
                    <Text style={styles.statNumber}>{memories.length}</Text>
                    <Text style={styles.statLabel}>Memories</Text>
                </View>
                <View style={styles.statCard}>
                    <Text style={styles.statNumber}>128</Text>
                    <Text style={styles.statLabel}>Highlights</Text>
                </View>
                <View style={styles.statCard}>
                    <Clock size={24} color={colors.primary} />
                    <Text style={styles.statLabel}>14 day streak</Text>
                </View>
            </View>

            {/* Memory Timeline */}
            <ScrollView
                contentContainerStyle={styles.timelineContainer}
                showsVerticalScrollIndicator={false}>
                <View style={styles.timelineLine} />

                {memories.map((memory, index) => (
                    <View key={memory.id} style={styles.timelineItem}>
                        <View style={styles.timelineDot} />
                        {renderMemoryCard(memory)}
                    </View>
                ))}
            </ScrollView>

            {/* Add Memory Button */}
            <TouchableOpacity
                style={styles.addMemoryButton}
                onPress={() => navigation.navigate('AddMemory')}>
                <View style={styles.addMemoryIcon}>
                    <Text style={styles.addMemoryPlus}>+</Text>
                </View>
                <Text style={styles.addMemoryText}>Add Memory</Text>
            </TouchableOpacity>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    headerTitle: {
        fontSize: 24,
        fontWeight: 'bold',
        color: colors.text,
    },
    headerSubtitle: {
        fontSize: 14,
        color: colors.textLight,
        marginTop: 2,
    },
    headerRight: {
        flexDirection: 'row',
    },
    headerButton: {
        padding: 8,
        backgroundColor: colors.background,
        borderRadius: 8,
    },
    statsContainer: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        marginBottom: 24,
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
        color: colors.primary,
        marginBottom: 4,
    },
    statLabel: {
        fontSize: 12,
        color: colors.textLight,
        textAlign: 'center',
    },
    timelineContainer: {
        paddingHorizontal: 16,
        paddingBottom: 100,
        position: 'relative',
    },
    timelineLine: {
        position: 'absolute',
        left: 35,
        top: 0,
        bottom: 0,
        width: 2,
        backgroundColor: colors.border,
    },
    timelineItem: {
        flexDirection: 'row',
        marginBottom: 20,
        position: 'relative',
    },
    timelineDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        backgroundColor: colors.primary,
        marginRight: 16,
        marginTop: 20,
        zIndex: 1,
    },
    memoryCard: {
        flex: 1,
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        marginLeft: 8,
    },
    memoryHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginBottom: 12,
    },
    bookInfo: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    bookCover: {
        width: 40,
        height: 60,
        borderRadius: 6,
        backgroundColor: colors.border,
        marginRight: 12,
    },
    bookTitle: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 2,
    },
    bookAuthor: {
        fontSize: 12,
        color: colors.textLight,
    },
    dateContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 4,
    },
    dateText: {
        fontSize: 12,
        color: colors.textLight,
    },
    memoryContent: {
        backgroundColor: colors.paper,
        padding: 16,
        borderRadius: 8,
        marginBottom: 12,
        position: 'relative',
    },
    quoteIcon: {
        position: 'absolute',
        top: -10,
        left: -10,
        backgroundColor: colors.surface,
        width: 32,
        height: 32,
        borderRadius: 16,
        justifyContent: 'center',
        alignItems: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 4,
        elevation: 2,
    },
    memoryText: {
        fontSize: 14,
        color: colors.text,
        lineHeight: 20,
        fontStyle: 'italic',
    },
    memoryFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    emotionBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 6,
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 20,
    },
    emotionText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '500',
    },
    memoryActions: {
        flexDirection: 'row',
        marginRight: 16,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        marginRight: 4,
    },
    actionText: {
        fontSize: 12,
        color: colors.textLight,
    },
    addMemoryButton: {
        position: 'absolute',
        bottom: 20,
        right: 20,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.primary,
        paddingHorizontal: 20,
        paddingVertical: 12,
        borderRadius: 30,
        marginRight: 8,
        shadowColor: colors.primary,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
        elevation: 8,
    },
    addMemoryIcon: {
        width: 24,
        height: 24,
        borderRadius: 12,
        backgroundColor: '#fff',
        justifyContent: 'center',
        alignItems: 'center',
    },
    addMemoryPlus: {
        color: colors.primary,
        fontSize: 18,
        fontWeight: 'bold',
        lineHeight: 20,
    },
    addMemoryText: {
        color: '#fff',
        fontSize: 14,
        fontWeight: '600',
    },
});

export default MemoriesScreen;