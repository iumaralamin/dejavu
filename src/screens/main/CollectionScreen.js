import React, { useEffect, useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert } from 'react-native';
import { BookOpen, ArrowLeft } from 'react-native-feather';
import BookRow from '../../components/book/BookRow';
import colors from '../../styles/colors';
import ActionSheet from '../../components/common/ActionSheet';
import { useGlobalStyles } from '../../styles/global';
import { db } from '../../firebase/config';
import { doc, getDoc, updateDoc, arrayRemove } from 'firebase/firestore';
import { getBook, removeBookFromCollection, reorderCollection } from '../../firebase/firestore';
import { getCurrentUser } from '../../firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useTheme } from '../../context/ThemeContext';
import { saveOfflineBook } from '../../utils/downloads';

const CollectionScreen = ({ route, navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const { mode } = useTheme();

    const { collectionId } = route.params || {};
    const [collection, setCollection] = useState(null);
    const [books, setBooks] = useState([]);
    const [sheetVisible, setSheetVisible] = useState(false);
    const [sheetTitle, setSheetTitle] = useState('');
    const [sheetOptions, setSheetOptions] = useState([]);

    const isOnline = useNetworkStatus();

    useEffect(() => {
        const parent = navigation.getParent && navigation.getParent();
        if (parent && parent.setOptions) {
            parent.setOptions({ tabBarStyle: { display: 'none' } });
        }
        return () => {
            const isDark = mode === 'dark';
            if (parent && parent.setOptions) {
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
            }
        };
    }, [navigation, mode]);

    useEffect(() => {
        const load = async () => {
            if (!collectionId) return;
            try {
                let col = route.params?.collection || null;

                // If we don't have a collection from params, try Firestore when online, otherwise try cached collection
                if (!col) {
                    if (isOnline) {
                        const ref = doc(db, 'userCollections', collectionId);
                        const snap = await getDoc(ref);
                        if (snap.exists()) col = { id: snap.id, ...snap.data() };
                    } else {
                        try {
                            const cached = await AsyncStorage.getItem(`offline:collection:${collectionId}`);
                            if (cached) {
                                const parsed = JSON.parse(cached);
                                setCollection(parsed);
                                setBooks(parsed.books || []);
                                return;
                            }
                        } catch (e) { /* ignore */ }
                    }
                }

                // If still no collection, try loading a cached copy
                if (!col) {
                    try {
                        const cached = await AsyncStorage.getItem(`offline:collection:${collectionId}`);
                        if (cached) col = JSON.parse(cached);
                    } catch (e) { /* ignore */ }
                }

                if (!col) return;
                setCollection(col);

                // Resolve book metadata, preferring online fetch but falling back to cached offline:book:<id>
                const ids = (col?.books || []).slice();
                const resolved = [];

                const extractAuthor = (book) => {
                    if (!book) return 'Unknown';
                    if (book.author && typeof book.author === 'string' && book.author.trim()) return book.author;
                    if (Array.isArray(book.authors) && book.authors.length) return book.authors.filter(a => !!a).join(', ');
                    if (book.authors && typeof book.authors === 'string' && book.authors.trim()) return book.authors;
                    if (book.volumeInfo && Array.isArray(book.volumeInfo.authors) && book.volumeInfo.authors.length) return book.volumeInfo.authors.filter(a => !!a).join(', ');
                    if (book.volumeInfo && book.volumeInfo.authors && typeof book.volumeInfo.authors === 'string' && book.volumeInfo.authors.trim()) return book.volumeInfo.authors;
                    if (book.uploaderName && typeof book.uploaderName === 'string' && book.uploaderName.trim()) return book.uploaderName;
                    return 'Unknown';
                };

                for (const id of ids) {
                    let b = null;
                    if (isOnline) {
                        try {
                            const fetched = await getBook(id);
                            if (fetched) {
                                b = fetched;
                                // persist offline book metadata and cover (best-effort)
                                try { await saveOfflineBook(fetched); } catch (e) { /* ignore */ }
                            }
                        } catch (e) {
                            // fallback to cached metadata
                            try {
                                const cb = await AsyncStorage.getItem(`offline:book:${id}`);
                                if (cb) b = JSON.parse(cb);
                            } catch (ee) { /* ignore */ }
                        }
                    } else {
                        try {
                            const cb = await AsyncStorage.getItem(`offline:book:${id}`);
                            if (cb) b = JSON.parse(cb);
                        } catch (e) { /* ignore */ }
                    }

                    if (b) {
                        resolved.push({ id: b.id, title: b.title || '', author: extractAuthor(b), cover: b.coverLocalPath || b.coverUrl || '' });
                    }
                }

                setBooks(resolved);

                // Save an offline copy of this collection with resolved book metadata
                try {
                    const toSave = { id: col.id, name: col.name, books: resolved };
                    await AsyncStorage.setItem(`offline:collection:${collectionId}`, JSON.stringify(toSave));
                } catch (e) { console.warn('failed to persist offline collection', e); }
            } catch (e) {
                console.error('load collection error', e);
                // final fallback: try cached collection
                try {
                    const cached = await AsyncStorage.getItem(`offline:collection:${collectionId}`);
                    if (cached) {
                        const parsed = JSON.parse(cached);
                        setCollection(parsed);
                        setBooks(parsed.books || []);
                    }
                } catch (ee) { /* ignore */ }
            }
        };
        load();
    }, [collectionId, isOnline]);

    const handleOpen = (book) => {
        if (!book) return;
        navigation.navigate('BookDetail', { bookId: book.id });
    };

    const handleRemove = async (book) => {
        if (!collectionId || !book?.id) return;
        try {
            const user = getCurrentUser();
            // remove from collectionBooks (membership)
            await removeBookFromCollection(collectionId, book.id, user?.uid);
            // remove from userCollections.books ordering if present
            try {
                const ref = doc(db, 'userCollections', collectionId);
                await updateDoc(ref, { books: arrayRemove(book.id) });
            } catch (e) {
                // non-fatal if userCollections doesn't track books
                console.warn('Failed to remove from userCollections.books', e);
            }
            setBooks(prev => prev.filter(b => b.id !== book.id));
        } catch (e) {
            console.error('remove from collection failed', e);
            Alert.alert('Error', 'Failed to remove book');
        }
    };

    const moveBook = async (bookId, direction) => {
        const idx = books.findIndex(b => b.id === bookId);
        if (idx === -1) return;
        const newIndex = direction === 'up' ? Math.max(0, idx - 1) : Math.min(books.length - 1, idx + 1);
        if (newIndex === idx) return;
        const newBooks = books.slice();
        const [moved] = newBooks.splice(idx, 1);
        newBooks.splice(newIndex, 0, moved);
        setBooks(newBooks);

        try {
            const ids = newBooks.map(b => b.id);
            const ref = doc(db, 'userCollections', collectionId);
            await updateDoc(ref, { books: ids });
            
            // also update via helper for consistency
            await reorderCollection(collectionId, ids);
        } catch (e) {
            console.error('reorder failed', e);
            Alert.alert('Error', 'Failed to save order');
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.title}>{collection?.name || 'Collection'}</Text>
            </View>

            <FlatList
                data={books}
                keyExtractor={b => b.id}
                renderItem={({ item }) => (
                    <BookRow
                        book={item}
                        onOpen={() => handleOpen(item)}
                        onOptions={() => {
                            setSheetTitle(item.title || 'Options');
                            setSheetOptions([

                                { text: 'Remove from Collection', style: 'destructive', onPress: () => handleRemove(item) },
                            ]);
                            setSheetVisible(true);
                        }}
                    />
                )}
                contentContainerStyle={{ padding: 16, flexGrow: 1 }}
                ListEmptyComponent={
                    <View style={styles.empty}>
                        <BookOpen size={64} color={colors.text} />
                        <Text style={styles.emptyTitle}>Empty Collection</Text>
                        <Text style={styles.emptyText}>Add books to this collection to see them here.</Text>
                    </View>
                }
            />
            <ActionSheet visible={sheetVisible} title={sheetTitle} options={sheetOptions} onClose={() => setSheetVisible(false)} />
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    header: { padding: 16, borderBottomWidth: 1, borderBottomColor: c.border, flexDirection: 'row', alignItems: 'center' },
    backButton: { marginRight: 12 },
    title: { fontSize: 20, fontWeight: '700', color: c.text, flex: 1 },
    empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
    emptyTitle: { fontSize: 18, fontWeight: '600', color: c.text, marginTop: 16 },
    emptyText: { fontSize: 14, color: c.textLight, textAlign: 'center', marginTop: 8 },
});

export default CollectionScreen;
