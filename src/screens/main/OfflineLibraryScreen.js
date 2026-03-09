import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    Image,
    RefreshControl,
    Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BookOpen, Download, Trash2 } from 'react-native-feather';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DeviceEventEmitter } from 'react-native';
import ActionSheet from '../../components/common/ActionSheet';
import { getCurrentUser } from '../../firebase/auth';
import { removeLocalDownloadsForUser } from '../../utils/downloads';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { useGlobalStyles } from '../../styles/global';
import colors from '../../styles/colors';

export default function OfflineLibraryScreen({ navigation }) {
    useGlobalStyles();
    const [books, setBooks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [sheetVisible, setSheetVisible] = useState(false);
    const [sheetTitle, setSheetTitle] = useState('');
    const [sheetOptions, setSheetOptions] = useState([]);
    const sheetBookRef = useRef(null);

    // Debugging UI/state (useful to inspect AsyncStorage offline keys)
    const [debugVisible, setDebugVisible] = useState(false);
    const [debugDump, setDebugDump] = useState(null);
    const [debugLoading, setDebugLoading] = useState(false);

    // Network / back-online banner
    const styles = getStyles(colors);
    const isOnline = useNetworkStatus();
    const [showBackOnline, setShowBackOnline] = useState(false);
    const backOnlineTimeoutRef = useRef(null);

    const loadDownloadedBooks = useCallback(async () => {
        try {
            const dir = `${FileSystem.documentDirectory}books`;
            const info = await FileSystem.getInfoAsync(dir);

            if (!info.exists) {
                setBooks([]);
                return;
            }

            const files = await FileSystem.readDirectoryAsync(dir);

            // Try to map filenames to book metadata
            const user = getCurrentUser();
            let downloadMap = {};

            if (user) {
                const downloadsCacheKey = `offline:downloads:${user.uid}`;
                try {
                    const cached = await AsyncStorage.getItem(downloadsCacheKey);
                    if (cached) {
                        downloadMap = JSON.parse(cached) || {};
                    }
                } catch (e) {
                    console.warn('failed to read downloads cache', e);
                }
            }

            const loaded = [];
            const downloadKeys = Object.keys(downloadMap || {});

            for (const name of files) {
                let title = name.replace(/\.[^.]+$/, '');
                let cover = 'https://via.placeholder.com/200x300';
                let coverLocal = null;

                const rawName = name || '';
                let lname = rawName.toLowerCase();
                let mappedBookId = downloadMap[lname];

                if (!mappedBookId) {
                    try {
                        const dn = decodeURIComponent(rawName).toLowerCase();
                        if (dn) {
                            mappedBookId = downloadMap[dn];
                            lname = dn;
                        }
                    } catch (err) {
                        // ignore decode errors
                    }
                }

                // Fallback: try partial / suffix matching
                if (!mappedBookId) {
                    const nameNoExt = lname.replace(/\.[^.]+$/, '');
                    for (const k of downloadKeys) {
                        if (!k) continue;
                        const key = k.toLowerCase();
                        if (key === lname || key === nameNoExt) {
                            mappedBookId = downloadMap[k];
                            break;
                        }
                        if (key.endsWith(lname) || key.endsWith(nameNoExt) || key.includes(lname) || key.includes(nameNoExt) || lname.includes(key)) {
                            mappedBookId = downloadMap[k];
                            break;
                        }
                    }
                }

                // If no mapping found, try to scan offline:book:* cache for matches
                if (!mappedBookId) {
                    try {
                        const allKeys = await AsyncStorage.getAllKeys();
                        const bookKeys = allKeys.filter(k => k && k.indexOf('offline:book:') === 0);
                        for (const bk of bookKeys) {
                            try {
                                const raw = await AsyncStorage.getItem(bk);
                                if (!raw) continue;
                                const ob = JSON.parse(raw);
                                if (!ob) continue;

                                // Match by title
                                if (ob.title) {
                                    const tn = String(ob.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                                    const fn = name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                                    if (tn && fn && (tn === fn || tn.includes(fn) || fn.includes(tn))) {
                                        mappedBookId = ob.id;
                                        if (ob.coverLocalPath) {
                                            try {
                                                const info = await FileSystem.getInfoAsync(ob.coverLocalPath);
                                                if (info && info.exists) {
                                                    coverLocal = ob.coverLocalPath;
                                                }
                                            } catch (e) { }
                                        }
                                        break;
                                    }
                                }
                            } catch (e) { /* ignore */ }
                        }
                    } catch (e) { /* ignore */ }
                }

                // Get book metadata from offline:book:* cache
                if (mappedBookId) {
                    try {
                        const key = `offline:book:${mappedBookId}`;
                        const cb = await AsyncStorage.getItem(key);
                        if (cb) {
                            const b = JSON.parse(cb);
                            if (b) {
                                console.log('[OfflineLibrary] resolved offline meta for', mappedBookId, b.title, b.coverLocalPath);
                                title = b.title || title;

                                // Prefer an existing local cover path
                                if (b.coverLocalPath && !coverLocal) {
                                    try {
                                        const info = await FileSystem.getInfoAsync(b.coverLocalPath);
                                        if (info && info.exists) {
                                            coverLocal = b.coverLocalPath;
                                        }
                                    } catch (e) { /* ignore */ }
                                }

                                // If coverLocal still missing, try persistent covers folder by book id
                                if (!coverLocal) {
                                    const destDir = `${FileSystem.documentDirectory}covers`;
                                    const suspects = [`${destDir}/${mappedBookId}.jpg`, `${destDir}/${mappedBookId}.png`, `${destDir}/${mappedBookId}.jpeg`];
                                    for (const s of suspects) {
                                        try {
                                            const si = await FileSystem.getInfoAsync(s);
                                            if (si && si.exists) { coverLocal = s; break; }
                                        } catch (e) { }
                                    }

                                    if (coverLocal) {
                                        // persist updated coverLocalPath into offline:book
                                        try {
                                            const patched = { ...(b || {}), coverLocalPath: coverLocal };
                                            await AsyncStorage.setItem(key, JSON.stringify(patched));
                                            console.log('[OfflineLibrary] patched coverLocalPath for', mappedBookId, coverLocal);
                                        } catch (e) { /* ignore */ }
                                    }
                                }

                                cover = coverLocal || b.coverUrl || cover;
                            }
                        } else {
                            console.log('[OfflineLibrary] no offline metadata found for', mappedBookId);
                            // try locate cover by id
                            const destDir = `${FileSystem.documentDirectory}covers`;
                            const suspects = [`${destDir}/${mappedBookId}.jpg`, `${destDir}/${mappedBookId}.png`, `${destDir}/${mappedBookId}.jpeg`];
                            for (const s of suspects) {
                                try {
                                    const si = await FileSystem.getInfoAsync(s);
                                    if (si && si.exists) { coverLocal = s; break; }
                                } catch (e) { }
                            }
                            if (coverLocal) cover = coverLocal;
                        }
                    } catch (e) {
                        console.warn('failed to get offline book', e);
                    }
                } else {
                    // No mapping: try second-pass scan of offline:book entries to match filename by cover local basename
                    try {
                        const allKeys = await AsyncStorage.getAllKeys();
                        const bookKeys = allKeys.filter(k => k && k.indexOf('offline:book:') === 0);
                        for (const bk of bookKeys) {
                            try {
                                const raw = await AsyncStorage.getItem(bk);
                                if (!raw) continue;
                                const ob = JSON.parse(raw);
                                if (!ob) continue;
                                // if cover local exists and basename matches this file name
                                if (ob.coverLocalPath) {
                                    const base = (ob.coverLocalPath.split('/').pop() || '').toLowerCase();
                                    if (base === name.toLowerCase()) {
                                        mappedBookId = ob.id;
                                        title = ob.title || title;
                                        cover = ob.coverLocalPath;
                                        console.log('[OfflineLibrary] matched file to offline book by cover basename', name, bk, ob.title);
                                        break;
                                    }
                                }

                                // also try title slug match (catch-all)
                                if (ob.title) {
                                    const tn = String(ob.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                                    const fn = name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                                    if (tn && fn && (tn === fn || tn.includes(fn) || fn.includes(tn))) {
                                        mappedBookId = ob.id;
                                        title = ob.title || title;
                                        if (ob.coverLocalPath) cover = ob.coverLocalPath;
                                        console.log('[OfflineLibrary] matched file to offline book by title', name, bk, ob.title);
                                        break;
                                    }
                                }

                            } catch (e) { /* ignore per-key parse errors */ }
                        }
                    } catch (e) { /* ignore scan errors */ }
                }

                cover = coverLocal || cover;

                loaded.push({
                    id: name,
                    bookId: mappedBookId || '',
                    title,
                    uri: `${dir}/${name}`,
                    cover,
                });
            }

            // Sort A-Z by title
            loaded.sort((a, b) => {
                const an = (a?.title || '').toLowerCase();
                const bn = (b?.title || '').toLowerCase();
                if (an < bn) return -1;
                if (an > bn) return 1;
                return 0;
            });

            setBooks(loaded);
        } catch (e) {
            console.error('loadDownloadedBooks error', e);
            setBooks([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadDownloadedBooks();
        const sub = DeviceEventEmitter.addListener('downloads:changed', async () => {
            try { await loadDownloadedBooks(); } catch (e) { }
        });
        return () => {
            try { sub.remove(); } catch (e) { }
        };
    }, [loadDownloadedBooks]);

    // Show a small 'Back online' banner when network becomes available while on this screen
    // Only show on a transition from offline -> online (avoid showing on initial mount)
    const prevOnlineRef = useRef(isOnline);
    useEffect(() => {
        const wasOnline = prevOnlineRef.current;
        // If we went from offline to online, show the banner
        if (isOnline && !wasOnline) {
            setShowBackOnline(true);
            if (backOnlineTimeoutRef.current) clearTimeout(backOnlineTimeoutRef.current);
            backOnlineTimeoutRef.current = setTimeout(() => setShowBackOnline(false), 6000);
        } else if (!isOnline) {
            setShowBackOnline(false);
            if (backOnlineTimeoutRef.current) { clearTimeout(backOnlineTimeoutRef.current); backOnlineTimeoutRef.current = null; }
        }
        prevOnlineRef.current = isOnline;

        return () => {
            if (backOnlineTimeoutRef.current) { clearTimeout(backOnlineTimeoutRef.current); backOnlineTimeoutRef.current = null; }
        };
    }, [isOnline]);

    const handleBackOnlinePress = () => {
        setShowBackOnline(false);
        // navigate to home tab main screen
        navigation.navigate('HomeTab', { screen: 'HomeMain' });
    };

    // Developer helper: dump offline AsyncStorage keys and values
    const dumpOfflineDebug = async () => {
        try {
            setDebugLoading(true);
            const keys = await AsyncStorage.getAllKeys();
            const offlineKeys = keys.filter(k => k && (k.indexOf('offline:book:') === 0 || k.indexOf('offline:downloads:') === 0 || k.indexOf('offline:userCollections:') === 0));
            const out = {};
            for (const k of offlineKeys) {
                try {
                    const v = await AsyncStorage.getItem(k);
                    try { out[k] = v ? JSON.parse(v) : null; } catch (e) { out[k] = v; }
                } catch (e) {
                    out[k] = { error: e.message };
                }
            }
            console.log('[OfflineLibrary] DEBUG keys:', offlineKeys);
            console.log('[OfflineLibrary] DEBUG data:', out);
            setDebugDump(out);
            setDebugVisible(true);
        } catch (e) {
            console.error('[OfflineLibrary] DEBUG dump failed', e);
            Alert.alert('Debug dump failed', e.message || String(e));
        } finally {
            setDebugLoading(false);
        }
    };

    const handleDelete = async (item) => {
        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Login required', 'Please login to delete downloads');
                return;
            }

            Alert.alert('Delete Download?', `Remove "${item.title}"?`, [
                { text: 'Cancel', onPress: () => { }, style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const bookToDelete = item.bookId ? { id: item.bookId } : { id: item.id };
                            const res = await removeLocalDownloadsForUser(bookToDelete, user.uid);
                            try { DeviceEventEmitter.emit('downloads:changed', { bookId: item.bookId || item.id, userId: user.uid }); } catch (e) { }
                            if ((res.deletedFiles || []).length > 0 || (res.deletedDocs || []).length > 0) {
                                setBooks(prev => prev.filter(b => b.id !== item.id));
                                Alert.alert('Deleted', 'Download removed');
                            }
                        } catch (e) {
                            console.error('delete failed', e);
                            Alert.alert('Error', 'Failed to delete');
                        }
                    }
                }
            ]);
        } catch (e) {
            console.error('handleDelete error', e);
        }
    };

    const handleOpenBook = (item) => {
        if (!item.uri) {
            Alert.alert('Error', 'File not found');
            return;
        }
        navigation.navigate('PDFViewer', {
            isLocal: true,
            localUri: item.uri,
            bookTitle: item.title || 'PDF',
        });
    };

    const handleOptions = (item) => {
        sheetBookRef.current = item;
        setSheetTitle(item.title || 'File');
        setSheetOptions([
            {
                text: 'Delete',
                style: 'destructive',
                onPress: () => handleDelete(item)
            }
        ]);
        setSheetVisible(true);
    };

    const renderBook = ({ item }) => (
        <View style={styles.bookItem}>
            <TouchableOpacity
                style={styles.bookContent}
                onPress={() => handleOpenBook(item)}
            >
                <Image
                    source={{ uri: item.cover || 'https://via.placeholder.com/200x300' }}
                    style={styles.cover}
                />
                <View style={styles.bookInfo}>
                    <Text style={styles.title} numberOfLines={2}>{item.title}</Text>
                    <View style={styles.footer}>
                        <Download size={14} color={colors.primary} />
                        <Text style={styles.downloadText}>Offline</Text>
                    </View>
                </View>
            </TouchableOpacity>
            <TouchableOpacity
                style={styles.deleteButton}
                onPress={() => handleDelete(item)}
            >
                <Trash2 size={18} color={colors.error} />
            </TouchableOpacity>
        </View>
    );

    return (
        <SafeAreaView style={styles.container}>
            {/* Header */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerTitle}>Offline Library</Text>
                    <Text style={styles.headerSubtitle}>Downloaded books</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity style={{ marginLeft: 12 }} onPress={dumpOfflineDebug}>
                        <Text style={{ color: '#1e88ff', fontWeight: '700' }}>{debugLoading ? '...' : 'Debug'}</Text>
                    </TouchableOpacity>
                </View>
            </View>

            {showBackOnline && (
                <TouchableOpacity style={styles.onlineBanner} onPress={handleBackOnlinePress}>
                    <Text style={styles.onlineBannerText}>Back online — Tap to return to Home</Text>
                </TouchableOpacity>
            )}

            {/* Books Grid/List */}
            <FlatList
                data={books}
                renderItem={renderBook}
                keyExtractor={item => item.id}
                numColumns={2}
                columnWrapperStyle={styles.gridRow}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={() => {
                        setRefreshing(true);
                        loadDownloadedBooks();
                    }} />
                }
                ListEmptyComponent={
                    !loading && (
                        <View style={styles.empty}>
                            <BookOpen size={64} color={colors.primary} />
                            <Text style={styles.emptyTitle}>No Downloads Yet</Text>
                            <Text style={styles.emptyText}>
                                Download books from the home feed to read them offline.
                            </Text>
                        </View>
                    )
                }
            />

            <ActionSheet visible={sheetVisible} title={sheetTitle} options={sheetOptions} onClose={() => setSheetVisible(false)} />

            {/* Debug modal */}
            <Modal visible={debugVisible} transparent animationType="fade">
                <View style={styles.debugOverlay}>
                    <View style={styles.debugModal}>
                        <Text style={styles.debugTitle}>Offline Debug</Text>
                        <Text style={styles.debugText}>Keys: {debugDump ? Object.keys(debugDump).length : 0}</Text>
                        <View style={{ flex: 1, marginTop: 8 }}>
                            <FlatList
                                data={debugDump ? Object.entries(debugDump) : []}
                                keyExtractor={([k]) => k}
                                renderItem={({ item }) => {
                                    const [k, v] = item;
                                    return (
                                        <View style={styles.debugRow}>
                                            <Text style={styles.debugKey}>{k}</Text>
                                            <Text style={styles.debugVal} numberOfLines={2}>{typeof v === 'string' ? v : JSON.stringify(v)}</Text>
                                        </View>
                                    );
                                }}
                            />
                        </View>
                        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
                            <TouchableOpacity onPress={() => setDebugVisible(false)}>
                                <Text style={{ color: colors.primary, fontWeight: '700' }}>Close</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const getStyles = (c) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },

    header: {
        paddingHorizontal: 16,
        paddingVertical: 18,
        backgroundColor: c.surface,
    },
    headerTitle: { color: c.text, fontSize: 26, fontWeight: '700' },
    headerSubtitle: { color: c.textLight, fontSize: 13, marginTop: 2 },

    listContent: { paddingHorizontal: 8, paddingVertical: 12, paddingBottom: 100 },
    gridRow: { justifyContent: 'space-between', marginBottom: 12 },

    bookItem: {
        flex: 0.45,
        backgroundColor: c.surface,
        borderRadius: 12,
        overflow: 'hidden',
        elevation: 2,
        shadowColor: '#000',
        shadowOpacity: 0.1,
        shadowRadius: 4,
        shadowOffset: { width: 0, height: 2 },
        position: 'relative',
    },

    bookContent: {
        flex: 1,
    },

    cover: {
        width: '100%',
        height: 180,
        backgroundColor: c.divider,
    },

    bookInfo: {
        padding: 10,
        minHeight: 80,
        justifyContent: 'space-between',
    },

    title: {
        color: c.text,
        fontSize: 14,
        fontWeight: '700',
        marginBottom: 8,
    },

    footer: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
    },

    downloadText: {
        color: c.primary,
        fontSize: 12,
        fontWeight: '600',
        marginLeft: 6,
    },

    deleteButton: {
        position: 'absolute',
        top: 8,
        right: 8,
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: 'rgba(255, 255, 255, 0.95)',
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 3,
        shadowColor: '#000',
        shadowOpacity: 0.2,
        shadowRadius: 3,
        shadowOffset: { width: 0, height: 1 },
    },

    empty: { alignItems: 'center', marginTop: 100 },
    emptyTitle: { color: c.text, fontSize: 18, marginTop: 16, fontWeight: '600' },
    emptyText: { color: c.textLight, textAlign: 'center', marginTop: 8, paddingHorizontal: 20 },

    /* Debug modal styles */
    debugOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 16 },
    debugModal: { backgroundColor: c.surface, borderRadius: 12, padding: 12, maxHeight: '80%' },
    debugTitle: { fontSize: 18, fontWeight: '700', color: c.text },
    debugText: { color: c.textLight, marginTop: 6 },
    debugRow: { borderBottomWidth: 1, borderBottomColor: c.divider, paddingVertical: 8 },
    debugKey: { color: c.text, fontWeight: '700' },
    debugVal: { color: c.textLight, marginTop: 4 },

    /* Back-online banner */
    onlineBanner: {
        paddingHorizontal: 16,
        paddingVertical: 10,
        backgroundColor: c.memory,
        borderTopWidth: 1,
        borderColor: c.border,
    },
    onlineBannerText: {
        color: c.success,
        fontWeight: '700',
        textAlign: 'center',
    },
});
