// src/screens/main/SearchScreen.js
import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TextInput,
    FlatList,
    TouchableOpacity,
    Image,
    Keyboard,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, X, BookOpen, ArrowLeft } from 'react-native-feather';
import BookCard from '../../components/book/BookCard';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { db } from '../../firebase/config';
import {
    collection,
    getDocs,
    query as fbQuery,
    orderBy,
    limit as fbLimit,
    doc,
    setDoc,
    updateDoc,
    where,
    serverTimestamp,
} from 'firebase/firestore';
import { getCurrentUser } from '../../firebase/auth';
import { useTheme } from '../../context/ThemeContext';

const SearchScreen = ({ navigation }) => {
    // support theme re-render
    useGlobalStyles();
    const styles = getStyles(colors);
    const { mode } = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const [recentSearches, setRecentSearches] = useState([]);
    const [allResults, setAllResults] = useState([]); // All filtered results
    const [displayedResults, setDisplayedResults] = useState([]); // Paginated results to display
    const [isSearching, setIsSearching] = useState(false);
    const [activeFilter, setActiveFilter] = useState('all');
    const [cachedBooks, setCachedBooks] = useState([]);
    const [loadingMore, setLoadingMore] = useState(false);
    const currentPageRef = useRef(0);
    const PAGE_SIZE = 20;

    /* Hide tab bar */
    useEffect(() => {
        const parent = navigation.getParent?.();
        parent?.setOptions?.({ tabBarStyle: { display: 'none' } });
        return () => {
            const isDark = mode === 'dark';
            parent?.setOptions?.({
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

    const filters = [
        { id: 'all', label: 'All' },
        { id: 'fiction', label: 'Fiction' },
        { id: 'sci-fi', label: 'Sci-Fi' },
        { id: 'mystery', label: 'Mystery' },
        { id: 'romance', label: 'Romance' },
        { id: 'thriller', label: 'Thriller' },
    ];

    /* FIX: return books instead of relying on async state */
    const ensureCachedBooks = async () => {
        if (cachedBooks.length > 0) return cachedBooks;

        try {
            const q = fbQuery(
                collection(db, 'books'),
                orderBy('createdAt', 'desc'),
                fbLimit(200)
            );
            const snap = await getDocs(q);
            const docs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            setCachedBooks(docs);
            return docs;
        } catch (e) {
            console.error('Failed to fetch books', e);
            return [];
        }
    };

    const RECENT_SEARCHES_KEY = 'recentSearches_v1';

    const loadRecentSearches = async () => {
        try {
            const user = getCurrentUser();
            if (!user) return;

            const q = fbQuery(
                collection(db, 'users', user.uid, 'recentSearches'),
                where('active', '==', true)
            );
            const snap = await getDocs(q);
            let searches = snap.docs.map(d => ({
                query: d.data().query,
                createdAt: d.data().createdAt,
            }));

            // Sort by createdAt descending (newest first)
            searches.sort((a, b) => {
                const aTime = a.createdAt?.toMillis?.() || a.createdAt || 0;
                const bTime = b.createdAt?.toMillis?.() || b.createdAt || 0;
                return bTime - aTime;
            });

            // Keep only the 5 most recent
            searches = searches.slice(0, 5);
            setRecentSearches(searches.map(s => s.query));
        } catch (e) {
            console.error('Failed to load recent searches:', e);
        }
    };

    const saveRecentSearches = async (searchQuery) => {
        try {
            const user = getCurrentUser();
            if (!user) return;

            const docRef = doc(db, 'users', user.uid, 'recentSearches', searchQuery);
            await setDoc(docRef, {
                query: searchQuery,
                active: true,
                createdAt: serverTimestamp(),
            }, { merge: true });
        } catch (e) {
            console.error('Failed to save search:', e);
        }
    };

    const markSearchAsInactive = async (searchQuery) => {
        try {
            const user = getCurrentUser();
            if (!user) return;

            const docRef = doc(db, 'users', user.uid, 'recentSearches', searchQuery);
            await setDoc(docRef, { active: false }, { merge: true });
        } catch (e) {
            console.error('Failed to mark search as inactive:', e);
        }
    };

    const clearAllSearches = async () => {
        try {
            const user = getCurrentUser();
            if (!user) return;

            for (const search of recentSearches) {
                await markSearchAsInactive(search);
            }
            setRecentSearches([]);
        } catch (e) {
            console.error('Failed to clear searches:', e);
        }
    };

    useEffect(() => {
        loadRecentSearches();
    }, []);

    /* FIXED SEARCH with pagination */
    const performSearch = async (text) => {
        const queryTrim = text.trim();
        if (!queryTrim) {
            setAllResults([]);
            setDisplayedResults([]);
            setIsSearching(false);
            currentPageRef.current = 0;
            return;
        }

        setIsSearching(true);
        currentPageRef.current = 0;

        const books = await ensureCachedBooks();
        const qLower = queryTrim.toLowerCase();

        let results = books.filter(book => {
            const title = (book.title || '').toLowerCase();
            const author = (book.author || '').toLowerCase();
            const genre = (book.genre || '').toLowerCase();
            const desc = (book.description || '').toLowerCase();

            return (
                title.includes(qLower) ||
                author.includes(qLower) ||
                genre.includes(qLower) ||
                desc.includes(qLower)
            );
        });

        if (activeFilter !== 'all') {
            results = results.filter(book =>
                (book.genre || '').toLowerCase().includes(activeFilter)
            );
        }

        setAllResults(results);
        // Load first page of results
        setDisplayedResults(results.slice(0, PAGE_SIZE));

        // Save search to recent searches
        await saveRecentSearches(queryTrim);
        await loadRecentSearches();

        setIsSearching(false);
    };

    const loadMoreResults = () => {
        if (loadingMore || currentPageRef.current * PAGE_SIZE >= allResults.length) return;

        setLoadingMore(true);
        currentPageRef.current += 1;
        const startIdx = currentPageRef.current * PAGE_SIZE;
        const endIdx = startIdx + PAGE_SIZE;
        const newResults = allResults.slice(0, endIdx);

        setDisplayedResults(newResults);
        setLoadingMore(false);
    };

    useEffect(() => {
        const t = setTimeout(() => performSearch(searchQuery), 400);
        return () => clearTimeout(t);
    }, [searchQuery, activeFilter, cachedBooks]);

    const clearSearch = () => {
        setSearchQuery('');
        setAllResults([]);
        setDisplayedResults([]);
        currentPageRef.current = 0;
        Keyboard.dismiss();
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            {/* Combined Header with Search Input */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <ArrowLeft size={22} color={colors.text} />
                </TouchableOpacity>
                <View style={styles.searchInputContainer}>
                    <Search size={20} color={colors.textLight} />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Search books, authors..."
                        placeholderTextColor={colors.textLight}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        autoFocus
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={clearSearch}>
                            <X size={20} color={colors.textLight} />
                        </TouchableOpacity>
                    )}
                </View>
            </View>

            {/* Results / Recent */}
            {searchQuery.length > 0 ? (
                <FlatList
                    data={displayedResults}
                    keyExtractor={item => item.id}
                    onEndReached={() => loadMoreResults()}
                    onEndReachedThreshold={0.3}
                    renderItem={({ item }) => (
                        <BookCard
                            book={item}
                            onPress={() =>
                                navigation.navigate('BookDetail', { bookId: item.id })
                            }
                        />
                    )}
                    ListHeaderComponent={
                        <Text style={styles.resultsTitle}>
                            {isSearching ? 'Searching…' : `Found ${allResults.length} results`}
                        </Text>
                    }
                    ListFooterComponent={
                        loadingMore && (
                            <View style={styles.loadingContainer}>
                                <ActivityIndicator size="small" color={colors.primary} />
                            </View>
                        )
                    }
                    ListEmptyComponent={
                        !isSearching && (
                            <View style={styles.emptyResults}>
                                <BookOpen size={64} color={colors.border} />
                                <Text style={styles.emptyResultsTitle}>No books found</Text>
                            </View>
                        )
                    }
                />
            ) : (
                <View style={styles.recentSearchesContainer}>
                    {recentSearches.length > 0 && (
                        <View style={styles.recentSearchesHeader}>
                            <Text style={styles.recentSearchesTitle}>Recent Searches</Text>
                            <TouchableOpacity
                                onPress={clearAllSearches}>
                                <Text style={styles.clearAllText}>Clear all</Text>
                            </TouchableOpacity>
                        </View>
                    )}

                    {recentSearches.map((s, i) => (
                        <TouchableOpacity
                            key={i}
                            style={styles.recentSearchItem}
                            onPress={() => setSearchQuery(s)}
                        >
                            <Search size={16} color={colors.textLight} />
                            <Text style={styles.recentSearchText}>{s}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            )}
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 12,
        gap: 12,
    },
    backButton: { padding: 6 },
    searchInputContainer: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: c.surface,
        borderRadius: 12,
        paddingHorizontal: 12,
        height: 50,
    },
    searchInput: { flex: 1, marginLeft: 8, fontSize: 16, color: c.text },
    resultsTitle: { padding: 16, fontSize: 18, fontWeight: '600', color: c.text },
    recentSearchesContainer: { padding: 16 },
    recentSearchesHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    recentSearchesTitle: { fontSize: 18, fontWeight: '600', color: c.text },
    clearAllText: { color: c.primary },
    recentSearchItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: c.border,
    },
    recentSearchText: { marginLeft: 10, color: c.text },
    emptyResults: { alignItems: 'center', paddingTop: 80 },
    emptyResultsTitle: { marginTop: 16, fontSize: 18, color: c.text },
    loadingContainer: { padding: 16, alignItems: 'center' },
});

export default SearchScreen;
