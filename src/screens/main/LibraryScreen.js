// src/screens/main/LibraryScreen.js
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
    Modal,
    TextInput,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Search, BookOpen, Plus, Trash2, MoreVertical, Download } from 'react-native-feather';
import * as FileSystem from 'expo-file-system';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';

import {
    getBook,
    getUserCollections,
    createCollection,
    deleteCollection,
    deleteBook,
} from '../../firebase/firestore';
import { removeLocalDownloadsForUser } from '../../utils/downloads';
import { DeviceEventEmitter } from 'react-native';
import ActionSheet from '../../components/common/ActionSheet';
import { getCurrentUser } from '../../firebase/auth';
import { db } from '../../firebase/config';
import { collection, query, where, onSnapshot, doc, updateDoc, getDocs } from 'firebase/firestore';
import { useGlobalStyles } from '../../styles/global';
import colors from '../../styles/colors';

const TABS = ['collections', 'downloaded'];

export default function LibraryScreen({ navigation }) {
    useGlobalStyles();
    const styles = getStyles(colors);
    // Start with network hook early so we can choose the default tab without flicker
    const isOnlineFlag = useNetworkStatus();

    // Set default active tab to Downloads when offline/unknown to ensure Collections aren't shown
    const [activeTab, setActiveTab] = useState(isOnlineFlag ? 'collections' : 'downloaded');
    const [books, setBooks] = useState([]);


    const [collections, setCollections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // When offline we want downloads to be the default and hide Collections
    const forcedByOfflineRef = useRef(false);

    useEffect(() => {
        // If we go offline, force the downloaded tab and remember we did so
        if (!isOnlineFlag) {
            if (activeTab !== 'downloaded') {
                setActiveTab('downloaded');
                forcedByOfflineRef.current = true;
            }
        } else {
            // If we previously forced the tab due to offline state, restore to collections when back online
            if (forcedByOfflineRef.current) {
                setActiveTab('collections');
                forcedByOfflineRef.current = false;
            }
        }
    }, [isOnlineFlag]);

    const [modalVisible, setModalVisible] = useState(false);
    const [collectionName, setCollectionName] = useState('');
    const [renameTarget, setRenameTarget] = useState(null);
    const [sheetVisible, setSheetVisible] = useState(false);
    const [sheetTitle, setSheetTitle] = useState('');
    const [sheetOptions, setSheetOptions] = useState([]);
    const [undoVisible, setUndoVisible] = useState(false);
    const [undoItem, setUndoItem] = useState(null);
    const undoTimerRef = useRef(null);

    // Track downloaded book IDs for offline indicator
    const [downloadedIds, setDownloadedIds] = useState(new Set());

    // Track whether collections came from a cached source
    const [collectionsCached, setCollectionsCached] = useState(false);

    const loadDownloadedIds = useCallback(async () => {
        try {
            const user = getCurrentUser();
            if (!user) {
                setDownloadedIds(new Set());
                return;
            }
            const cacheKey = `offline:downloads:${user.uid}`;
            let mapping = {};
            try {
                const raw = await AsyncStorage.getItem(cacheKey);
                mapping = raw ? JSON.parse(raw) : {};
            } catch (e) {
                mapping = {};
            }

            // If online try to refresh from Firestore and persist
            if (isOnlineFlag) {
                try {
                    const dq = query(collection(db, 'downloads'), where('userId', '==', user.uid));
                    const snap = await getDocs(dq);
                    snap.docs.forEach(d => {
                        const data = d.data() || {};
                        const bookId = data.bookId || null;
                        if (bookId) mapping[bookId] = bookId;
                        const fn = data.fileName || '';
                        if (fn) mapping[String(fn).toLowerCase()] = bookId || mapping[String(fn).toLowerCase()];
                    });
                    try { await AsyncStorage.setItem(cacheKey, JSON.stringify(mapping)); } catch (e) { }
                } catch (e) { /* ignore firestore refresh errors */ }
            }

            const ids = new Set(Object.values(mapping).filter(Boolean));
            setDownloadedIds(ids);
        } catch (e) {
            setDownloadedIds(new Set());
        }
    }, [isOnlineFlag]);

    useEffect(() => {
        loadDownloadedIds();
        const sub = DeviceEventEmitter.addListener('downloads:changed', async () => {
            try { await loadDownloadedIds(); } catch (e) { }
        });
        return () => {
            try { sub.remove(); } catch (e) { }
        };
    }, [loadDownloadedIds]);

    /* ---------------- (saved -> favorites handled in collections) ---------------- */

    /* ---------------- FETCH DOWNLOADED ---------------- */

    const loadDownloadedBooks = useCallback(async () => {
        try {
            const dir = `${FileSystem.documentDirectory}books`;
            const info = await FileSystem.getInfoAsync(dir);

            if (!info.exists) {
                setBooks([]);
                return;
            }

            const files = await FileSystem.readDirectoryAsync(dir);

            // try to map filenames to recorded downloads to obtain bookId
            const user = getCurrentUser();
            let downloadMap = {};

            const downloadsCacheKey = user ? `offline:downloads:${user.uid}` : null;

            if (user) {
                if (!isOnlineFlag && downloadsCacheKey) {
                    try {
                        const cached = await AsyncStorage.getItem(downloadsCacheKey);
                        if (cached) {
                            downloadMap = JSON.parse(cached) || {};
                        }
                    } catch (e) {
                        console.warn('failed to read downloads cache', e);
                    }
                } else {
                    try {
                        const dq = query(collection(db, 'downloads'), where('userId', '==', user.uid));
                        const snap = await getDocs(dq);
                        snap.docs.forEach(d => {
                            const data = d.data() || {};
                            const fn = data.fileName || '';
                            const lp = data.localPath || '';
                            const addKey = (k) => {
                                if (!k) return;
                                const key = String(k).toLowerCase();
                                if (key) downloadMap[key] = data.bookId || null;
                            };

                            addKey(fn);
                            if (lp) {
                                // full path
                                addKey(lp);
                                // basename
                                const parts = lp.split('/');
                                const base = parts[parts.length - 1];
                                addKey(base);
                            }
                        });

                        // persist downloads mapping for offline use
                        try {
                            if (downloadsCacheKey) await AsyncStorage.setItem(downloadsCacheKey, JSON.stringify(downloadMap));
                        } catch (e) {
                            console.warn('failed to write downloads cache', e);
                        }
                    } catch (e) {
                        console.error('failed to load downloads mapping', e);
                    }
                }
            }

            const loaded = [];
            const downloadKeys = Object.keys(downloadMap || {});
            for (const name of files) {
                let title = name.replace(/\.[^.]+$/, '');
                let cover = 'https://via.placeholder.com/100x100';
                // try case-insensitive and decoded lookups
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

                // Fallback: try partial / suffix matching against stored keys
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

                // If we still don't have a mapping, try to find a matching offline:book by checking saved cover paths / filename heuristics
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
                                // match by coverLocalPath equals file path or basename
                                if (ob.coverLocalPath) {
                                    const base = (ob.coverLocalPath.split('/').pop() || '').toLowerCase();
                                    if (base && (base === lname || base === (lname.replace(/\.[^.]+$/, '')))) {
                                        mappedBookId = ob.id;
                                        break;
                                    }
                                    if (String(ob.coverLocalPath).toLowerCase() === (String(`${dir}/${name}`).toLowerCase())) {
                                        mappedBookId = ob.id;
                                        break;
                                    }
                                }
                                // match by metadata title vs filename
                                if (ob.title) {
                                    const tn = String(ob.title || '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                                    const fn = name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
                                    if (tn && fn && (tn === fn || tn.includes(fn) || fn.includes(tn))) {
                                        mappedBookId = ob.id;
                                        break;
                                    }
                                }
                            } catch (e) { /* ignore per-key parse errors */ }
                        }
                    } catch (e) { /* ignore scan errors */ }
                }

                if (mappedBookId) {
                    try {
                        // try to fetch book metadata; if offline use cached book info
                        let b = null;
                        try {
                            b = await getBook(mappedBookId);
                            // cache resolved book for offline reads
                            try { await AsyncStorage.setItem(`offline:book:${mappedBookId}`, JSON.stringify(b)); } catch (e) { }
                        } catch (e) {
                            if (!isOnlineFlag) {
                                try {
                                    const cb = await AsyncStorage.getItem(`offline:book:${mappedBookId}`);
                                    if (cb) b = JSON.parse(cb);
                                } catch (ee) {
                                    // ignore
                                }
                            } else {
                                throw e;
                            }
                        }

                        if (b) {
                            title = b.title || title;

                            // Attempt to use a locally cached cover image when possible.
                            let localCover = null;
                            try {
                                // Check if a cached version exists in the offline book cache
                                const cb = await AsyncStorage.getItem(`offline:book:${mappedBookId}`);
                                const cached = cb ? JSON.parse(cb) : null;
                                if (cached && cached.coverLocalPath) {
                                    // make sure the file still exists
                                    try {
                                        const info = await FileSystem.getInfoAsync(cached.coverLocalPath);
                                        if (info && info.exists) {
                                            localCover = cached.coverLocalPath;
                                        }
                                    } catch (e) { /* ignore */ }
                                }
                            } catch (e) { /* ignore */ }

                            // If online and we have a remote cover URL, ensure we have a local copy
                            if (!localCover && isOnlineFlag && b.coverUrl) {
                                try {
                                    const extMatch = (b.coverUrl.split('?')[0].split('.').pop() || 'jpg').toLowerCase();
                                    const destDir = `${FileSystem.cacheDirectory}covers`;
                                    try { await FileSystem.makeDirectoryAsync(destDir, { intermediates: true }); } catch (e) { }
                                    const localPath = `${destDir}/${mappedBookId}.${extMatch}`;
                                    const info = await FileSystem.getInfoAsync(localPath);
                                    if (!info.exists) {
                                        await FileSystem.downloadAsync(b.coverUrl, localPath);
                                    }
                                    localCover = localPath;
                                    // persist local cover path into the offline book cache
                                    try {
                                        const toSave = { ...(b || {}), coverLocalPath: localCover };
                                        await AsyncStorage.setItem(`offline:book:${mappedBookId}`, JSON.stringify(toSave));
                                    } catch (e) { /* ignore */ }
                                } catch (e) {
                                    // ignore download errors and fall back to remote url
                                    console.warn('failed to download cover', e);
                                }
                            }

                            cover = localCover || b.coverUrl || cover;
                        }
                    } catch (e) {
                        console.error('failed to resolve book for downloaded file', name, e);
                    }
                }

                loaded.push({
                    id: name,
                    title,
                    author: 'Downloaded',
                    local: true,
                    uri: `${dir}/${name}`,
                    cover,
                });
            }

            // sort downloaded books A-Z by title
            try {
                loaded.sort((a, b) => {
                    const an = (a?.title || '').toLowerCase();
                    const bn = (b?.title || '').toLowerCase();
                    if (an < bn) return -1;
                    if (an > bn) return 1;
                    return 0;
                });
            } catch (e) {
                // ignore sort errors
            }
            setBooks(loaded);
        } catch (e) {
            console.error('loadDownloadedBooks error', e);
            setBooks([]);
        }
    }, [isOnlineFlag]);

    // polls handled via effect when `downloaded` tab is active

    /* ---------------- COLLECTIONS ---------------- */
    // set up realtime listeners for collections and likes to auto-update UI
    const loadCollections = useCallback(() => {
        let user = getCurrentUser();

        // If no user in auth (can happen during cold start/offline), try to restore any cached collections
        if (!user) {
            (async () => {
                try {
                    const keys = await AsyncStorage.getAllKeys();
                    const found = keys.find(k => k && k.indexOf('offline:userCollections:') === 0);
                    if (found) {
                        const v = await AsyncStorage.getItem(found);
                        if (v) {
                            const cols = JSON.parse(v) || [];
                            setCollections(cols);
                        }
                    }
                } catch (e) {
                    console.warn('failed to restore collections from cache', e);
                }
            })();

            // no realtime listeners when no user available
            return () => { };
        }

        const cacheKey = `offline:userCollections:${user.uid}`;

        if (!isOnlineFlag) {
            // offline: try to restore from cache for the signed-in user
            (async () => {
                try {
                    const v = await AsyncStorage.getItem(cacheKey);
                    if (v) {
                        const cols = JSON.parse(v) || [];
                        setCollections(cols);
                    }
                } catch (e) {
                    console.warn('failed to read collections cache', e);
                }
            })();

            // no realtime listeners when offline
            return () => { };
        }

        const colsRef = query(collection(db, 'userCollections'), where('userId', '==', user.uid));
        const booksRef = query(collection(db, 'collectionBooks'), where('userId', '==', user.uid));

        const unsubCols = onSnapshot(colsRef, snap => {
            const cols = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            // sort collections A-Z by name (case-insensitive)
            cols.sort((a, b) => {
                const an = (a?.name || '').toLowerCase();
                const bn = (b?.name || '').toLowerCase();
                if (an < bn) return -1;
                if (an > bn) return 1;
                return 0;
            });
            // we'll merge with favorites once we have likes
            setCollections(prev => {
                // preserve favorites at front if already present
                const fav = prev.find(c => c && c.id === 'favorites');
                const result = fav ? [fav, ...cols] : cols;
                // cache result for offline
                (async () => {
                    try { await AsyncStorage.setItem(cacheKey, JSON.stringify(result)); } catch (e) { }
                })();
                return result;
            });
        }, err => console.error('collections onSnapshot error', err));

        // Listen to collection-book relationship changes to trigger library refresh
        const unsubBooks = onSnapshot(booksRef, snap => {
            // Whenever any collectionBooks change, library updates automatically
        }, err => console.error('collectionBooks onSnapshot error', err));

        return () => {
            try { unsubCols && unsubCols(); } catch (e) { }
            try { unsubBooks && unsubBooks(); } catch (e) { }
        };
    }, [isOnlineFlag]);

    /* ---------------- EFFECT ---------------- */
    useEffect(() => {
        setLoading(true);

        let unsub;
        // Use an effectiveTab concept: treat unknown/null as offline and default to 'downloaded'
        const effectiveTab = (isOnlineFlag === true) ? activeTab : 'downloaded';

        if (effectiveTab === 'downloaded') {
            loadDownloadedBooks().finally(() => setLoading(false));
        }
        if (effectiveTab === 'collections') {
            // loadCollections returns an unsubscribe function or a no-op when offline
            unsub = loadCollections();
            setLoading(false);
        }

        // Also attempt to restore cached collections proactively so they show in the UI even if the tab wasn't active at mount
        (async () => {
            try {
                const user = getCurrentUser();
                if (!user) {
                    const keys = await AsyncStorage.getAllKeys();
                    const found = keys.find(k => k && k.indexOf('offline:userCollections:') === 0);
                    if (found) {
                        const v = await AsyncStorage.getItem(found);
                        if (v) {
                            const cols = JSON.parse(v) || [];
                            setCollections(cols);
                            setCollectionsCached(true);
                        }
                    }
                } else {
                    const cacheKey = `offline:userCollections:${user.uid}`;
                    try {
                        const v = await AsyncStorage.getItem(cacheKey);
                        if (v) {
                            const cols = JSON.parse(v) || [];
                            setCollections(cols);
                            setCollectionsCached(true);
                        }
                    } catch (e) { /* ignore */ }
                }
            } catch (e) { /* ignore */ }
        })();

        // Ensure activeTab is valid for current visibility: if offline force 'downloaded'
        if (isOnlineFlag !== true && activeTab !== 'downloaded') {
            setActiveTab('downloaded');
            forcedByOfflineRef.current = true;
        }

        return () => unsub && unsub();
    }, [activeTab, loadCollections, isOnlineFlag]);

    /* ---------------- RENDER BOOK ---------------- */
    const performDeleteCollection = async (item) => {
        try {
            if (!item || item.id === 'favorites') return; // favorites cannot be deleted
            const user = getCurrentUser();
            const res = await deleteCollection(item.id, user?.uid);
            if (res && res.success) {
                loadCollections();
                // show undo card
                setUndoItem(item);
                setUndoVisible(true);
                if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
                undoTimerRef.current = setTimeout(() => {
                    setUndoVisible(false);
                    setUndoItem(null);
                    undoTimerRef.current = null;
                }, 5000);
            } else {
                throw new Error(res?.error || 'delete failed');
            }
        } catch (e) {
            console.error('deleteCollection failed', e);
            Alert.alert('Error', 'Failed to delete collection');
        }
    };

    const handleUndo = async () => {
        if (!undoItem) return;
        try {
            const user = getCurrentUser();
            if (!user) throw new Error('not logged in');
            const created = await createCollection(user.uid, undoItem.name);
            if (created && created.success) {
                const newId = created.collectionId;
                await updateDoc(doc(db, 'userCollections', newId), { books: undoItem.books || [] });
                loadCollections();
            }
        } catch (err) {
            console.error('undo create failed', err);
        } finally {
            if (undoTimerRef.current) {
                clearTimeout(undoTimerRef.current);
                undoTimerRef.current = null;
            }
            setUndoVisible(false);
            setUndoItem(null);
        }
    };

    // Options icon will open the same sheet used for long-press actions

    const renderCollection = ({ item }) => {
        const onLongOptions = () => {
            if (item.id === 'favorites') return;
            setSheetTitle(item.name);
            setSheetOptions([
                { text: 'Delete', style: 'destructive', onPress: () => performDeleteCollection(item) }
            ]);
            setSheetVisible(true);
        };

        const bookCount = (item.books || []).length;

        const content = (
            <View style={styles.collectionRow}>
                <TouchableOpacity
                    style={{ flex: 1 }}
                    onPress={() => navigation.navigate('Collection', { collectionId: item.id, collection: item })}
                >
                    <Text style={styles.title}>{item.name}</Text>
                    <Text style={[styles.subtitle, bookCount === 0 && styles.emptySubtitle]}>
                        {bookCount === 0 ? 'Empty collection' : `${bookCount} ${bookCount === 1 ? 'book' : 'books'}`}
                    </Text>
                </TouchableOpacity>
                {item.id !== 'favorites' && (
                    <TouchableOpacity
                        style={styles.optionsButton}
                        onPress={() => {
                            setSheetTitle(item.name);
                            setSheetOptions([
                                { text: 'Rename', onPress: () => { setRenameTarget(item); setCollectionName(item.name || ''); setModalVisible(true); } },
                                { text: 'Delete', style: 'destructive', onPress: () => performDeleteCollection(item) }
                            ]);
                            setSheetVisible(true);
                        }}
                    >
                        <MoreVertical width={20} height={20} color={colors.primary} />
                    </TouchableOpacity>
                )}
            </View>
        );

        return content;
    };

    const handleBookOptions = async (item) => {
        try {
            if (item.local) {
                // local file actions via sheet
                setSheetTitle(item.title || 'File');
                setSheetOptions([
                    {
                        text: 'Delete File', style: 'destructive', onPress: async () => {
                            try {
                                await FileSystem.deleteAsync(item.uri, { idempotent: true });
                                setBooks((prev) => prev.filter(b => b.id !== item.id));
                            } catch (e) {
                                console.error('delete local file failed', e);
                                Alert.alert('Error', 'Failed to delete file');
                            }
                        }
                    }
                ]);
                setSheetVisible(true);
                return;
            }

            const user = getCurrentUser();
            const isUploader = user && item.id && (user.uid === (item.uploaderId || item.uploader));
            const pinLabel = item.pinned ? 'Unpin' : 'Pin';
            const deleteLabel = isUploader ? 'Delete Book' : 'Remove from Favorites';

            setSheetTitle(item.title || 'Options');
            setSheetOptions([
                {
                    text: pinLabel, onPress: async () => {
                        try {
                            if (!item.id) return;
                            const bookRef = doc(db, 'books', item.id);
                            await updateDoc(bookRef, { pinned: !item.pinned });
                            setBooks((prev) => prev.map(b => b.id === item.id ? { ...b, pinned: !b.pinned } : b));
                        } catch (e) {
                            console.error('pin error', e);
                            Alert.alert('Error', 'Failed to toggle pin');
                        }
                    }
                },
                {
                    text: deleteLabel, style: 'destructive', onPress: async () => {
                        try {
                            if (!user) {
                                Alert.alert('Login required', 'Please login to manage collections');
                                return;
                            }
                            // remove any local downloads for this user before removing from library
                            try {
                                const res = await removeLocalDownloadsForUser(item, user.uid);
                                try { DeviceEventEmitter.emit('downloads:changed', { bookId: item.id, userId: user.uid }); } catch (e) { }
                                if ((res.deletedFiles || []).length > 0 || (res.deletedDocs || []).length > 0) {
                                    setBooks((prev) => prev.filter(b => b.id !== item.id));
                                    Alert.alert('Deleted', 'Downloaded file removed');
                                }
                            } catch (e) { console.warn('removeLocalDownloadsForUser failed', e); }

                            if (isUploader) {
                                // attempt to remove local downloaded files for this user
                                try {
                                    const dq = query(collection(db, 'downloads'), where('bookId', '==', item.id), where('userId', '==', user.uid));
                                    const snap = await getDocs(dq);
                                    for (const d of snap.docs) {
                                        const data = d.data() || {};
                                        const candidates = [];
                                        if (data.localPath) candidates.push(data.localPath);
                                        if (data.fileName) candidates.push(`${FileSystem.documentDirectory}books/${data.fileName}`);
                                        const fileUrl = item?.bookUrl || item?.fileUrl || (item && item.file && item.file.url) || '';
                                        if (fileUrl) candidates.push(`${FileSystem.documentDirectory}books/${fileUrl.split('/').pop().split('?')[0]}`);
                                        for (const p of candidates) {
                                            if (!p) continue;
                                            try { await FileSystem.deleteAsync(p, { idempotent: true }); } catch (e) { }
                                        }
                                    }
                                } catch (e) {
                                    console.warn('Local cleanup failed', e);
                                }

                                await deleteBook(item.id, user.uid);
                                setBooks((prev) => prev.filter(b => b.id !== item.id));
                            } else {
                                // Likes/ favorites removed — hide from UI and instruct user
                                setBooks((prev) => prev.filter(b => b.id !== item.id));
                                Alert.alert('Removed', 'Use Collections to manage saved books');
                            }
                        } catch (e) {
                            console.error('delete/remove saved error', e);
                            Alert.alert('Error', 'Failed to perform action');
                        }
                    }
                }
            ]);
            setSheetVisible(true);
        } catch (e) {
            console.error('handleBookOptions error', e);
        }
    };

    const deleteLocalFile = async (item) => {
        try {
            const user = getCurrentUser();
            if (!user) throw new Error('No user');
            const res = await removeLocalDownloadsForUser(item, user.uid);
            try { DeviceEventEmitter.emit('downloads:changed', { bookId: item.id, userId: user.uid }); } catch (e) { }
            if ((res.deletedFiles || []).length > 0 || (res.deletedDocs || []).length > 0) {
                setBooks((prev) => prev.filter(b => b.id !== item.id));
                Alert.alert('Deleted', 'Downloaded file removed');
            } else {
                Alert.alert('Deleted', 'No local file found; download records removed if any');
            }
        } catch (e) {
            console.error('delete local file failed', e);
            Alert.alert('Error', 'Failed to delete file');
        }
    };

    const renderBook = ({ item }) => {
        const content = (
            <View style={styles.row}>
                <TouchableOpacity
                    style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                    onPress={() => {
                        if (item.local) {
                            // Open downloaded book in-app
                            navigation.navigate('PDFViewer', {
                                isLocal: true,
                                localUri: item.uri,
                                bookTitle: item.title || 'PDF',
                            });
                        } else {
                            navigation.navigate('BookDetail', { bookId: item.id });
                        }
                    }}
                >
                    <Image source={{ uri: item.cover || 'https://via.placeholder.com/100x100' }} style={styles.cover} />
                    <View style={{ flex: 1 }}>
                        <Text numberOfLines={1} style={styles.title}>{item.title}</Text>
                        <Text numberOfLines={1} style={styles.subtitle}>{item.author}</Text>
                    </View>
                </TouchableOpacity>
                {(item.local || (item.id && downloadedIds && downloadedIds.has(item.id))) && (
                    <View style={styles.offlineBadge}>
                        <Text style={styles.offlineBadgeText}>Available offline</Text>
                    </View>
                )}
                <TouchableOpacity style={styles.optionsButton} onPress={() => handleBookOptions(item)}>
                    <MoreVertical width={20} height={20} color={colors.primary} />
                </TouchableOpacity>
            </View>
        );

        return content;
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* OFFLINE BANNER */}
            {!isOnlineFlag && (
                <View style={styles.offlineBanner}>

                    <Text style={styles.offlineBannerText}>You're offline</Text>

                </View>
            )}

            {/* ---------- HEADER ---------- */}
            <View style={styles.header}>
                <View>
                    <Text style={styles.headerText}>Your Library</Text>
                </View>
                {isOnlineFlag === true && (
                    <View style={styles.headerIcons}>
                        <TouchableOpacity onPress={() => navigation.navigate('Search')}>
                            <Search size={18} color={colors.primary} />
                        </TouchableOpacity>
                    </View>
                )}
            </View>

            {/* ---------- TABS ---------- */}
            {/* Hide the Collections tab when offline; show only Downloads */}
            {(() => {
                const visibleTabs = (isOnlineFlag === true) ? TABS : ['downloaded'];
                return (
                    <View style={styles.tabs}>
                        {visibleTabs.map(tab => (
                            <TouchableOpacity
                                key={tab}
                                style={[
                                    styles.tab,
                                    activeTab === tab && styles.tabActive,
                                ]}
                                onPress={() => {
                                    // Prevent switching to Collections unless we explicitly know we're online
                                    if (tab === 'collections' && isOnlineFlag !== true) return;
                                    setActiveTab(tab);
                                }}>
                                <Text
                                    style={[
                                        styles.tabText,
                                        activeTab === tab && styles.tabTextActive,
                                    ]}>
                                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                );
            })()}

            {/* ---------- LIST ---------- */}
            {(() => {
                const effectiveTab = (isOnlineFlag === true) ? activeTab : 'downloaded';
                return (
                    <>
                        <FlatList
                            data={effectiveTab === 'collections' ? collections : books}
                            renderItem={effectiveTab === 'collections' ? renderCollection : renderBook}
                            keyExtractor={item => item.id}
                            contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 120 }}
                            refreshControl={
                                <RefreshControl refreshing={refreshing || loading} onRefresh={() => setRefreshing(true)} />
                            }
                            ListEmptyComponent={
                                !loading && (
                                    <View style={styles.empty}>
                                        <BookOpen size={64} color={colors.primary} />
                                        <Text style={styles.emptyTitle}>{collectionsCached && effectiveTab === 'collections' ? 'Cached collections' : 'Nothing here yet'}</Text>
                                        <Text style={styles.emptyText}>
                                            {effectiveTab === 'collections'
                                                ? (collectionsCached ? 'Showing cached collections while offline.' : 'Create a playlist to organize books.')
                                                : 'Downloaded books appear here.'}
                                        </Text>
                                    </View>
                                )
                            }
                        />

                        {/* ---------- FLOATING BUTTON ---------- */}
                        {isOnlineFlag === true && activeTab === 'collections' && (
                            <TouchableOpacity style={styles.fab} onPress={() => setModalVisible(true)}>
                                <Plus size={24} color="#fff" />
                            </TouchableOpacity>
                        )}
                    </>
                );
            })()}

            {/* ---------- MODAL ---------- */}
            <Modal visible={modalVisible} transparent animationType="fade">
                <View style={styles.modalOverlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>New Collection</Text>
                        <TextInput
                            placeholder="Collection name"
                            placeholderTextColor={colors.textLight}
                            value={collectionName}
                            onChangeText={setCollectionName}
                            style={styles.input}
                        />
                        <View style={styles.modalActions}>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <Text style={styles.cancel}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                onPress={async () => {
                                    const trimmedName = collectionName.trim();
                                    if (!trimmedName) {
                                        Alert.alert('Invalid name', 'Collection name cannot be empty');
                                        return;
                                    }

                                    const user = getCurrentUser();
                                    if (!user) {
                                        Alert.alert('Login required', 'Please log in to create or rename a collection');
                                        return;
                                    }

                                    try {
                                        if (renameTarget) {
                                            // rename existing collection
                                            await updateDoc(doc(db, 'userCollections', renameTarget.id), { name: trimmedName });
                                            setRenameTarget(null);
                                        } else {
                                            await createCollection(user.uid, trimmedName);
                                        }
                                        setCollectionName('');
                                        setModalVisible(false);
                                        loadCollections();
                                    } catch (err) {
                                        console.error('create/rename collection failed', err);
                                        Alert.alert('Error', 'Failed to create or rename collection');
                                    }
                                }}>
                                <Text style={styles.create}>{renameTarget ? 'Rename' : 'Create'}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>
            <ActionSheet visible={sheetVisible} title={sheetTitle} options={sheetOptions} onClose={() => setSheetVisible(false)} />

            {undoVisible && undoItem && (
                <View style={styles.undoCard}>
                    <Text style={styles.undoText}>{undoItem.name} deleted</Text>
                    <TouchableOpacity onPress={handleUndo} style={styles.undoButton}>
                        <Text style={styles.undoButtonText}>Undo</Text>
                    </TouchableOpacity>
                </View>
            )}
        </SafeAreaView>
    );
}

/* ---------------- STYLES ---------------- */
const getStyles = (c) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },

    header: {
        paddingHorizontal: 16,
        paddingVertical: 18,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: c.surface,
    },
    brand: { color: c.primary, fontSize: 14, fontWeight: '600' },
    headerText: { color: c.text, fontSize: 26, fontWeight: '700' },
    headerIcons: { flexDirection: 'row', alignItems: 'center' },

    tabs: { flexDirection: 'row', paddingHorizontal: 16, marginVertical: 12 },
    tab: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        backgroundColor: c.paper,
        borderRadius: 20,
        marginRight: 8,
    },
    tabActive: { backgroundColor: c.primary },
    tabText: { color: c.primary, fontSize: 14 },
    tabTextActive: { color: '#fff', fontWeight: '600' },

    offlineBanner: {
        backgroundColor: c.error,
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
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 6,
    },
    offlineLinkText: {
        color: '#fff',
        fontSize: 12,
        fontWeight: '700',
    },

    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
        backgroundColor: c.surface,
        marginBottom: 6,
        borderRadius: 8,
        paddingHorizontal: 8,
    },
    cover: { width: 64, height: 64, borderRadius: 6, marginRight: 12, backgroundColor: c.divider },
    title: { color: c.text, fontSize: 16, fontWeight: '700' },
    subtitle: { color: c.textLight, fontSize: 13, marginTop: 2 },
    emptySubtitle: { color: c.textLighter, fontStyle: 'italic' },

    offlineBadge: {
        backgroundColor: c.paper,
        borderColor: c.primary,
        borderWidth: 1,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 12,
        marginLeft: 8,
        alignSelf: 'center',
    },
    offlineBadgeText: { color: c.primary, fontSize: 12, fontWeight: '700' },

    collectionRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 16,
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
        backgroundColor: c.surface,
        paddingHorizontal: 8,
        borderRadius: 8,
        marginBottom: 6,
    },

    deleteAction: {
        backgroundColor: c.error,
        justifyContent: 'center',
        alignItems: 'center',
        width: 72,
        marginVertical: 6,
        borderRadius: 8,
    },
    optionsButton: {
        padding: 8,
        marginLeft: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
    renameAction: {
        backgroundColor: c.primary,
        justifyContent: 'center',
        alignItems: 'center',
        width: 88,
        marginVertical: 6,
        borderRadius: 8,
    },
    renameText: { color: '#fff', fontWeight: '700' },

    fab: {
        position: 'absolute',
        bottom: 90,
        right: 24,
        width: 56,
        height: 56,
        borderRadius: 28,
        backgroundColor: c.primary,
        justifyContent: 'center',
        alignItems: 'center',
        elevation: 3,
    },

    empty: { alignItems: 'center', marginTop: 80 },
    emptyTitle: { color: c.text, fontSize: 18, marginTop: 16 },
    emptyText: { color: c.textLight, textAlign: 'center', marginTop: 8 },

    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.4)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    modal: {
        width: '80%',
        backgroundColor: c.surface,
        padding: 20,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: c.border,
    },
    modalTitle: { color: c.text, fontSize: 18, marginBottom: 12 },
    input: {
        borderWidth: 1,
        borderColor: c.border,
        borderRadius: 8,
        padding: 12,
        color: c.text,
        backgroundColor: c.paper,
    },
    modalActions: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        marginTop: 16,
    },
    cancel: { color: c.primary, marginRight: 16 },
    create: { color: c.primary, fontWeight: '600' },
    undoCard: {
        position: 'absolute',
        left: 16,
        right: 16,
        bottom: 24,
        backgroundColor: c.primary,
        padding: 12,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        elevation: 6,
    },
    undoText: { color: '#fff', fontSize: 14, marginRight: 12 },
    undoButton: { backgroundColor: c.surface, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6 },
    undoButtonText: { color: c.primary, fontWeight: '700' },
});
