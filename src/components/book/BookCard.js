// src/components/book/BookCard.js
import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Image,
    Modal,
    FlatList,
    Alert,
    TextInput,
} from 'react-native';
import { MoreVertical, Plus, Minus, X, Check, BookOpen } from 'react-native-feather';
import { db } from '../../firebase/config';
import { doc, onSnapshot, collection, query, where, limit, getDocs, deleteDoc } from 'firebase/firestore';
import * as FileSystem from 'expo-file-system';
import { getCurrentUser, onAuthChange } from '../../firebase/auth';
import { getUserCollections, addBookToCollection, deleteBook, createCollection, removeBookFromCollection, checkBookInAnyCollection, getCollectionMemberships, reportBook, recordDownload, getUserProfile, ensureBookStats } from '../../firebase/firestore';
import { DeviceEventEmitter } from 'react-native';
import ExchangeUnlockModal from '../ExchangeUnlockModal';
import { removeLocalDownloadsForUser } from '../../utils/downloads';
import ActionSheet from '../common/ActionSheet';
import { useNavigation } from '@react-navigation/native';
import colors from '../../styles/colors';
import { avatarFor } from '../../utils/avatar';
import { useGlobalStyles } from '../../styles/global';

const BookCardBase = ({ book, onPress, onDelete = () => { } }) => {
    if (!book) return null; // Add this line to prevent errors if book is null or undefined
    useGlobalStyles();
    const styles = getStyles(colors);
    const navigation = useNavigation();
    const downloadResumableRef = useRef(null);
    const downloadCancelledRef = useRef(false);

    const [uploaderAvatar, setUploaderAvatar] = useState(avatarFor(book));
    const uploaderName = book?.uploaderName || book?.uploader || 'Anonymous';
    const [currentUser, setCurrentUser] = useState(getCurrentUser());
    const canDelete = currentUser?.uid === book?.uploaderId;
    const [collectionsModalVisible, setCollectionsModalVisible] = useState(false);
    const [userCollections, setUserCollections] = useState([]);
    const [creatingCollection, setCreatingCollection] = useState(false);
    const [newCollectionName, setNewCollectionName] = useState('');
    const [showCreateInput, setShowCreateInput] = useState(false);
    const [bookInAnyCollection, setBookInAnyCollection] = useState(false);
    const [isDownloaded, setIsDownloaded] = useState(false);
    const [collectionMemberships, setCollectionMemberships] = useState({});
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [unlockModalVisible, setUnlockModalVisible] = useState(false);
    const [userDownloadScore, setUserDownloadScore] = useState(0); // New state for user's download score (credits)
    const DOWNLOAD_COST = 3; // Define the cost of a download
    const [sheetVisible, setSheetVisible] = useState(false);
    const [sheetTitle, setSheetTitle] = useState('');
    const [sheetOptions, setSheetOptions] = useState([]);
    const [uploadedCountForUser, setUploadedCountForUser] = useState(0);
    const [canDownloadImmediately, setCanDownloadImmediately] = useState(false);
    // Initialize scores from book prop, will be updated by listener
    const [averageRating, setAverageRating] = useState(book?.averageRating ?? 0);
    const [reviewCount, setReviewCount] = useState(book?.reviewCount ?? 0);
    const [downloadCount, setDownloadCount] = useState(book?.downloadCount ?? 0);

    // Resolve uploader avatar from Firestore
    useEffect(() => {
        let mounted = true;
        const resolveAvatar = async () => {
            if (!book?.uploaderId) return;
            try {
                const profile = await getUserProfile(book.uploaderId);
                if (mounted) setUploaderAvatar(avatarFor(profile));
            } catch { }
        };
        resolveAvatar();
        return () => (mounted = false);
    }, [book?.uploaderId]);

    // Fetch user profile to get download credits
    useEffect(() => {
        let mounted = true;
        const fetchUserProfile = async () => {
            if (!currentUser?.uid) {
                if (mounted) setUserDownloadScore(0);
                return;
            }
            try {
                const profile = await getUserProfile(currentUser.uid);
                if (mounted) setUserDownloadScore(profile?.downloadCredits || 0);
            } catch (e) {
                console.error('Error fetching user profile for download score:', e);
                if (mounted) setUserDownloadScore(0);
            }
        };
        fetchUserProfile();
        return () => { mounted = false; };
    }, [currentUser?.uid]);

    // Subscribe to auth changes
    useEffect(() => {
        const unsub = onAuthChange(user => setCurrentUser(user));
        return () => unsub && unsub();
    }, []);

    // Initialize/sync scores from book prop
    useEffect(() => {
        if (book?.id) {
            console.log('[BookCard] Syncing scores from book prop:', {
                id: book.id,
                rating: book.averageRating,
                reviews: book.reviewCount,
                downloads: book.downloadCount
            });
            setAverageRating(book.averageRating ?? 0);
            setReviewCount(book.reviewCount ?? 0);
            setDownloadCount(book.downloadCount ?? 0);
        }
    }, [book?.id, book?.averageRating, book?.reviewCount, book?.downloadCount]);

    // Subscribe to book document to get updated rating and review counts (LIVE)
    useEffect(() => {
        let unsub;
        let mounted = true;

        if (!book?.id) {
            console.log('[BookCard] No book ID, skipping listener');
            return;
        }

        console.log('[BookCard] Setting up real-time listener for book:', book.id);

        // Ensure existing books have stat fields backfilled
        ensureBookStats(book.id).catch(e => console.warn('[BookCard] ensureBookStats error:', e));

        const bookRef = doc(db, 'books', book.id);
        unsub = onSnapshot(bookRef, async (snap) => {
            if (mounted && snap.exists()) {
                const data = snap.data();
                console.log(`[BookCard LIVE UPDATE] Book ${book.id}:`, {
                    rating: data.averageRating,
                    reviews: data.reviewCount,
                    downloads: data.downloadCount
                });
                setAverageRating(data.averageRating !== undefined ? data.averageRating : 0);
                setReviewCount(data.reviewCount !== undefined ? data.reviewCount : 0);
                setDownloadCount(data.downloadCount !== undefined ? data.downloadCount : 0);

                // If no averageRating, try to fetch from reviews collection to calculate it
                if (data.averageRating === undefined || data.averageRating === null) {
                    try {
                        console.log('[BookCard] Average rating missing, recalculating from reviews...');
                        // Reviews are stored in top-level reviews collection, not subcollection
                        const reviewsRef = collection(db, 'reviews');
                        const reviewsQuery = query(reviewsRef, where('bookId', '==', book.id));
                        const reviewsSnap = await getDocs(reviewsQuery);
                        if (mounted) {
                            setReviewCount(reviewsSnap.docs.length);

                            // Calculate average rating from reviews
                            if (reviewsSnap.docs.length > 0) {
                                const total = reviewsSnap.docs.reduce((sum, doc) => {
                                    const rating = doc.data()?.rating || 0;
                                    return sum + rating;
                                }, 0);
                                const avg = total / reviewsSnap.docs.length;
                                setAverageRating(avg);
                                console.log('[BookCard] Calculated average from', reviewsSnap.docs.length, 'reviews:', avg);
                            } else {
                                setAverageRating(0);
                            }
                        }
                    } catch (e) {
                        console.warn('Failed to fetch reviews for average:', e);
                        if (mounted) setAverageRating(0);
                    }
                }
            } else if (mounted) {
                console.warn('[BookCard] Snapshot does not exist for book:', book.id);
            }
        }, (err) => {
            console.error('Book onSnapshot error:', err);
        });

        return () => {
            console.log('[BookCard] Cleaning up listener for book:', book.id);
            mounted = false;
            unsub && unsub();
        };
    }, [book?.id]);



    // subscribe to downloads for this book and react to any changes for the current user
    useEffect(() => {
        let unsub;

        if (!book?.id || !currentUser?.uid) {
            setIsDownloaded(false);
            return () => { };
        }

        const dq = query(
            collection(db, 'downloads'),
            where('bookId', '==', book.id),
            where('userId', '==', currentUser.uid)
        );

        unsub = onSnapshot(dq, async (snap) => {
            try {
                if (!snap.docs || snap.docs.length === 0) {
                    setIsDownloaded(false);
                    return;
                }

                let found = false;
                const orphanedDocs = [];
                for (const d of snap.docs) {
                    const data = d.data() || {};
                    const candidates = [];
                    if (data.localPath) candidates.push(data.localPath);
                    if (data.fileName) candidates.push(`${FileSystem.documentDirectory}books/${data.fileName}`);

                    for (const p of candidates) {
                        if (!p) continue;
                        try {
                            const info = await FileSystem.getInfoAsync(p);
                            if (info.exists) {
                                found = true;
                                break;
                            }
                        } catch (e) {
                            // ignore
                        }
                    }

                    if (found) break;
                    // If we got here, file doesn't exist for this doc
                    orphanedDocs.push(d.id);
                }

                // Clean up orphaned download docs (Firestore entries without corresponding files)
                if (orphanedDocs.length > 0) {
                    try {
                        const batch = writeBatch(db);
                        for (const docId of orphanedDocs) {
                            batch.delete(doc(db, 'downloads', docId));
                        }
                        await batch.commit();
                        console.log('Cleaned up orphaned download docs:', orphanedDocs);
                    } catch (e) {
                        console.warn('Failed to clean up orphaned download docs:', e);
                    }
                }

                setIsDownloaded(found);
            } catch (e) {
                console.error('downloads onSnapshot processing error', e);
                setIsDownloaded(false);
            }
        }, err => {
            console.error('downloads onSnapshot error', err);
            setIsDownloaded(false);
        });

        return () => unsub && unsub();
    }, [book?.id, currentUser?.uid]);

    // Listen for local delete events emitted by removeLocalDownloadsForUser so UI updates immediately
    useEffect(() => {
        const handler = (payload) => {
            try {
                if (!payload) return;
                if (payload.bookId === book.id && payload.userId === currentUser?.uid) {
                    setIsDownloaded(false);
                }
            } catch (e) { }
        };

        const sub = DeviceEventEmitter.addListener('downloads:changed', handler);
        return () => sub && sub.remove && sub.remove();
    }, [book?.id, currentUser?.uid]);

    // Subscribe to real-time collection membership updates
    useEffect(() => {
        let unsub;
        let mounted = true;

        const user = getCurrentUser();
        if (!user || !book?.id) return;

        // Subscribe to collectionBooks collection for this book
        const cbQuery = query(
            collection(db, 'collectionBooks'),
            where('bookId', '==', book.id)
        );

        unsub = onSnapshot(cbQuery, async (snap) => {
            if (mounted) {
                // If any collection has this book, show checkmark
                const inAnyCollection = snap.docs.length > 0;
                setBookInAnyCollection(inAnyCollection);
            }
        }, (err) => {
            console.error('collectionBooks subscription error:', err);
        });

        return () => {
            mounted = false;
            unsub && unsub();
        };
    }, [book?.id]);

    // -------- ACTION HANDLERS --------

    const handleDelete = () => {
        Alert.alert('Delete Book', `Delete "${book.title}"?`, [
            { text: 'Cancel' },
            {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                    try {
                        try {
                            const user = getCurrentUser();
                            if (user) {
                                const dq = query(collection(db, 'downloads'), where('bookId', '==', book.id), where('userId', '==', user.uid));
                                const snap = await getDocs(dq);
                                for (const d of snap.docs) {
                                    const data = d.data() || {};
                                    const candidates = [];
                                    if (data.localPath) candidates.push(data.localPath);
                                    if (data.fileName) candidates.push(`${FileSystem.documentDirectory}books/${data.fileName}`);

                                    for (const p of candidates) {
                                        if (!p) continue;
                                        try {
                                            await FileSystem.deleteAsync(p, { idempotent: true });
                                        } catch (e) {
                                            // ignore
                                        }
                                    }
                                }
                            }
                        } catch (e) {
                            console.warn('Local cleanup before deleteBook failed', e);
                        }

                        await deleteBook(book.id, currentUser?.uid);
                        onDelete(book.id);
                    } catch (err) {
                        console.error('deleteBook flow error', err);
                        Alert.alert('Error', 'Delete failed');
                    }
                },
            },
        ]);
    };

    const loadCollections = async () => {
        try {
            const user = getCurrentUser();
            if (!user) return setUserCollections([]);
            const cols = await getUserCollections(user.uid);
            setUserCollections(cols);
            const memberships = await getCollectionMemberships(book.id, user.uid);
            setCollectionMemberships(memberships);
        } catch (e) {
            console.error('loadCollections error', e);
            setUserCollections([]);
        }
    };

    const handleOpenCollectionsModal = async () => {
        await loadCollections();
        setCollectionsModalVisible(true);
    };

    const checkBookMembership = async () => {
        try {
            const user = getCurrentUser();
            if (!user) return setBookInAnyCollection(false);
            const inAny = await checkBookInAnyCollection(book.id, user.uid);
            setBookInAnyCollection(!!inAny);
        } catch (e) {
            console.error('checkBookMembership error', e);
            setBookInAnyCollection(false);
        }
    };

    const handleToggleCollection = async (collection) => {
        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Login required', 'Please login to manage collections');
                return;
            }

            const isMember = collectionMemberships[collection.id];

            setCollectionMemberships(prev => {
                const updated = { ...prev };
                if (isMember) {
                    delete updated[collection.id];
                } else {
                    updated[collection.id] = true;
                }
                return updated;
            });

            if (isMember) {
                await removeBookFromCollection(collection.id, book.id, user.uid);
            } else {
                await addBookToCollection(collection.id, book.id, user.uid);
            }

            await checkBookMembership();
        } catch (e) {
            console.error('toggleCollection error', e);
            Alert.alert('Error', 'Failed to update collection');
            await loadCollections();
        }
    };

    const handleCreateAndAdd = async () => {
        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Login required', 'Please login to create collections');
                return;
            }
            if (!newCollectionName || !newCollectionName.trim()) {
                Alert.alert('Name required', 'Please provide a collection name');
                return;
            }
            setCreatingCollection(true);
            const res = await createCollection(user.uid, newCollectionName.trim());
            if (res && res.success && res.collectionId) {
                await addBookToCollection(res.collectionId, book.id, user.uid);
                setShowCreateInput(false);
                await loadCollections();
                await checkBookMembership();
            } else {
                throw new Error(res?.error || 'create failed');
            }
        } catch (e) {
            console.error('createCollection error', e);
            Alert.alert('Error', 'Failed to create collection');
        } finally {
            setCreatingCollection(false);
            setNewCollectionName('');
        }
    };

    // -------- DOWNLOAD HANDLER --------

    const startDownload = async () => {
        setUnlockModalVisible(false);
        if (isDownloaded) return;

        const user = getCurrentUser() || currentUser;
        if (!user) {
            Alert.alert('Login required', 'Please sign in to download books');
            return;
        }

        // Check eligibility BEFORE starting download
        try {
            const isUploader = user.uid === book.uploaderId;

            // Check if already downloaded/unlocked
            let alreadyUnlocked = false;
            try {
                const dq = query(
                    collection(db, 'downloads'),
                    where('bookId', '==', book.id),
                    where('userId', '==', user.uid)
                );
                const dsnap = await getDocs(dq);
                alreadyUnlocked = dsnap.docs.length > 0;
            } catch (e) {
                alreadyUnlocked = false;
            }

            // Also check unlockedBooks in user profile
            let isUnlockedInProfile = alreadyUnlocked;
            if (!isUnlockedInProfile) {
                try {
                    const profile = await getUserProfile(user.uid);
                    isUnlockedInProfile = (profile && profile.unlockedBooks && profile.unlockedBooks[book.id] === true);
                } catch (e) {
                    isUnlockedInProfile = false;
                }
            }

            // Free if uploader or already unlocked/downloaded
            if (!isUploader && !isUnlockedInProfile) {
                // Check credits
                const profile = await getUserProfile(user.uid);
                const credits = profile?.downloadCredits || 0;
                if (credits < 3) {
                    // Show unlock modal instead of alert
                    setUploadedCountForUser(credits);
                    setCanDownloadImmediately(false);
                    setUnlockModalVisible(true);
                    setIsDownloading(false);
                    return;
                }
            }
        } catch (e) {
            console.error('Error checking download eligibility:', e);
            Alert.alert('Error', 'Could not verify eligibility. Please try again.');
            setIsDownloading(false);
            return;
        }

        setIsDownloading(true);
        setDownloadProgress(0);
        downloadCancelledRef.current = false;

        try {
            const fileUrl = book.bookUrl || book.fileUrl || (book.file && book.file.url) || '';
            if (!fileUrl) {
                Alert.alert('Error', 'No file URL available');
                setIsDownloading(false);
                return;
            }

            let filename = fileUrl.split('/').pop().split('?')[0] || `book_${Date.now()}`;
            if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf';
            const booksDir = `${FileSystem.documentDirectory}books`;
            const dirInfo = await FileSystem.getInfoAsync(booksDir);
            if (!dirInfo.exists) await FileSystem.makeDirectoryAsync(booksDir, { intermediates: true });
            const dest = `${booksDir}/${filename}`;

            const downloadResumable = FileSystem.createDownloadResumable(
                fileUrl,
                dest,
                {},
                (downloadProgress) => {
                    const progress = downloadProgress.totalBytesExpectedToWrite > 0 ? (downloadProgress.totalBytesWritten / downloadProgress.totalBytesExpectedToWrite) : 0;
                    setDownloadProgress(progress);
                }
            );

            downloadResumableRef.current = downloadResumable;
            const result = await downloadResumable.downloadAsync();
            downloadResumableRef.current = null;
            const localPath = result && result.uri ? result.uri : dest;

            // Only record download if not cancelled
            if (!downloadCancelledRef.current) {
                setIsDownloaded(true);
                try {
                    await recordDownload(book.id, user.uid, { title: book.title, fileSize: book.fileSize || 0, fileName: filename, localPath: dest });
                } catch (e) {
                    console.warn('recordDownload failed', e);
                    Alert.alert('Error', 'Failed to record download. Please try again.');
                    // early return to avoid marking as downloaded in UI if recording failed
                    setIsDownloading(false);
                    return;
                }

                try {
                    const { saveLocalDownload } = require('../../utils/downloads');
                    await saveLocalDownload(book, user.uid, { fileName: filename, localPath: dest, title: book.title, coverUrl: book.coverUrl });
                } catch (err) {
                    console.warn('saveLocalDownload failed', err);
                }

                try {
                    const profile = await getUserProfile(user.uid);
                    setUserDownloadScore(profile?.downloadCredits || 0);
                } catch (e) {
                    console.warn('Failed to refresh user profile after download:', e);
                }
            }

            setIsDownloading(false);
            Alert.alert('Downloaded', 'Book is ready offline');
        } catch (error) {
            console.error('Download failed', error);
            setIsDownloading(false);
            setDownloadProgress(0);
            Alert.alert('Error', `Failed to download: ${error.message || 'Unknown error'}`);
        } finally {
            setTimeout(() => { setDownloadProgress(0); }, 800);
        }
    };

    const handleDownload = async () => {
        if (!book) return Alert.alert('Error', 'Book not available');

        const user = getCurrentUser();
        if (!user) {
            Alert.alert('Login required', 'Please sign in to download books');
            return;
        }

        // Determine eligibility before starting download to avoid consuming credits prematurely
        try {
            // Free download if uploader
            const isUploader = user.uid === book.uploaderId;

            // Check if user has already downloaded this book
            let alreadyDownloaded = false;
            try {
                const dq = query(
                    collection(db, 'downloads'),
                    where('bookId', '==', book.id),
                    where('userId', '==', user.uid)
                );
                const dsnap = await getDocs(dq);
                alreadyDownloaded = dsnap.docs.length > 0;
            } catch (e) {
                alreadyDownloaded = false;
            }

            // Also check unlockedBooks in user profile
            let isUnlocked = alreadyDownloaded;
            if (!isUnlocked) {
                try {
                    const profile = await getUserProfile(user.uid);
                    isUnlocked = (profile && profile.unlockedBooks && profile.unlockedBooks[book.id] === true);
                } catch (e) {
                    isUnlocked = false;
                }
            }

            // If uploader or already unlocked/downloaded, start download immediately
            if (isUploader || isUnlocked) {
                await startDownload();
                return;
            }

            // Otherwise get profile to check upload count / credits
            let profile = null;
            try { profile = await getUserProfile(user.uid); } catch (e) { profile = null; }
            let booksUploaded = (profile && typeof profile.booksUploaded === 'number') ? profile.booksUploaded : null;
            let downloadCredits = (profile && typeof profile.downloadCredits === 'number') ? profile.downloadCredits : 0;
            if (booksUploaded === null) {
                try {
                    const uq = query(collection(db, 'books'), where('uploaderId', '==', user.uid));
                    const usnap = await getDocs(uq);
                    booksUploaded = usnap.size;
                } catch (e) {
                    booksUploaded = 0;
                }
            }

            const required = 3;
            const hasCredits = Number(downloadCredits || 0) > 0;

            // Compute display progress (show full when already downloaded or has credits)
            let progress = 0;
            if (typeof booksUploaded === 'number') {
                progress = booksUploaded % required;
                if (progress === 0 && booksUploaded > 0) progress = required;
            }
            const displayCount = (alreadyDownloaded || hasCredits) ? required : progress;
            setUploadedCountForUser(displayCount);
            const canNow = hasCredits || (booksUploaded || 0) >= required;
            setCanDownloadImmediately(canNow);
            setUnlockModalVisible(true);

            if (canNow) {
                await startDownload();
                return;
            }
            // Otherwise, user needs to upload more; modal will guide them
            return;
        } catch (e) {
            console.warn('Failed to verify uploader count before download', e);
            Alert.alert('Error', 'Could not verify upload requirement. Try again later.');
            return;
        }

        // handleDownload returns early after showing modal or invoking startDownload
        return;
    };

    const handleCancelDownload = async () => {
        try {
            if (downloadResumableRef.current) {
                console.log('Pausing download...');
                downloadCancelledRef.current = true;
                await downloadResumableRef.current.pauseAsync();
                downloadResumableRef.current = null;
                setIsDownloading(false);
                setDownloadProgress(0);
            }
        } catch (e) {
            console.warn('handleCancelDownload error', e);
        }
    };
    const handleDeleteDownload = async () => {
        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Login required', 'Please login to delete downloads');
                return;
            }
            // Optimistically update UI so BookCard reflects deletion immediately
            setIsDownloaded(false);
            const res = await removeLocalDownloadsForUser(book, user.uid);
            try { DeviceEventEmitter.emit('downloads:changed', { bookId: book.id, userId: user.uid }); } catch (e) { }
            if ((res.deletedFiles || []).length > 0 || (res.deletedDocs || []).length > 0) {
                Alert.alert('Deleted', 'Downloaded file removed');
            } else {
                Alert.alert('Deleted', 'No local file found; download records removed if any');
            }
        } catch (e) {
            console.error('handleDeleteDownload error', e);
            Alert.alert('Error', 'Failed to delete download');
        }
    };
    const openMenu = () => {
        const options = [];
        if (isDownloaded) {
            options.push({
                text: 'Delete download', style: 'destructive', onPress: async () => {
                    try {
                        await handleDeleteDownload();
                    } catch (e) { }
                }
            });
        } else {
            options.push({ text: 'Download', onPress: async () => { try { await handleDownload(); } catch (e) { } } });
        }

        options.push({ text: 'View', onPress: () => navigation.navigate('BookDetail', { bookId: book.id }) });
        options.push({ text: 'Add to collection', onPress: () => handleOpenCollectionsModal() });
        if (canDelete) {
            options.push({ text: 'Delete', style: 'destructive', onPress: () => handleDelete() });
        }
        options.push({
            text: 'Report', onPress: async () => {
                try {
                    const user = getCurrentUser();
                    await reportBook(book.id, user?.uid || null);
                    Alert.alert('Reported', 'Thank you for reporting.');
                } catch (e) {
                    Alert.alert('Error', 'Failed to report');
                }
            }
        });

        setSheetTitle(book.title);
        setSheetOptions(options);
        setSheetVisible(true);
    };
    // -------- RENDER --------

    return (
        <>
            <View style={styles.container}>
                <View style={styles.postHeader}>
                    <TouchableOpacity style={styles.uploaderInfo} onPress={() => navigation.navigate('UserProfile', { userId: book.uploaderId })}>
                        <Image source={{ uri: uploaderAvatar }} style={styles.avatar} />
                        <Text style={styles.uploaderName}>{uploaderName}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => openMenu()} style={styles.headerMenuButton} accessibilityLabel="Open menu">
                        <View style={styles.menuCircle}>
                            <MoreVertical size={18} color={colors.text} />
                        </View>
                    </TouchableOpacity>
                </View>

                <TouchableOpacity onPress={onPress}>
                    <Image
                        source={{ uri: book.coverUrl || 'https://via.placeholder.com/600x400' }}
                        style={styles.coverImage}
                    />
                </TouchableOpacity>

                <View style={styles.content}>
                    <View style={styles.titleRow}>
                        <Text style={styles.title} numberOfLines={1} ellipsizeMode="tail">{book.title}</Text>
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                            <TouchableOpacity onPress={handleOpenCollectionsModal} style={styles.actionButtonTop}>
                                {bookInAnyCollection ? (
                                    <View style={[styles.iconCircle, styles.iconCircleAdd]}>
                                        <Check size={16} color="#fff" />
                                    </View>
                                ) : (
                                    <View style={[styles.iconCircle, styles.iconCircleAdd]}>
                                        <Plus size={16} color="#fff" />
                                    </View>
                                )}
                            </TouchableOpacity>
                            {isDownloaded && (
                                <View style={styles.offlineBadge} accessible accessibilityLabel="Available offline">
                                    <BookOpen size={12} color={colors.surface} />
                                </View>
                            )}
                        </View>
                    </View>
                    <Text style={styles.author} numberOfLines={1} ellipsizeMode="tail">{book.author || book.authors || 'Unknown author'}</Text>
                    <Text style={styles.countText}>
                        ⭐ {Number(averageRating || 0).toFixed(1)} · {reviewCount || 0} {(reviewCount || 0) === 1 ? 'Review' : 'Reviews'} · {downloadCount || 0} {(downloadCount || 0) === 1 ? 'Download' : 'Downloads'}
                    </Text>
                    {isDownloading && (
                        <View style={styles.downloadProgressRow}>
                            <View style={styles.progressBarBackground}>
                                <View style={[styles.progressBarFill, { width: `${Math.round((downloadProgress || 0) * 100)}%` }]} />
                            </View>
                            <Text style={styles.progressText}>{Math.round((downloadProgress || 0) * 100)}%</Text>
                            <TouchableOpacity style={styles.cancelDownloadButton} onPress={handleCancelDownload}>
                                <X size={20} color="#fff" />
                            </TouchableOpacity>
                        </View>
                    )}
                </View>
            </View>

            <ExchangeUnlockModal
                visible={unlockModalVisible}
                onClose={() => setUnlockModalVisible(false)}
                currentScore={userDownloadScore}
                downloadCost={DOWNLOAD_COST}
                canDownloadFree={(currentUser?.uid === book?.uploaderId) || isDownloaded}
                onDownload={() => handleDownload()}
                onGoUpload={() => { setUnlockModalVisible(false); navigation.navigate('UploadTab'); }}
            />

            <Modal visible={collectionsModalVisible} transparent animationType="fade" onRequestClose={() => setCollectionsModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalTopRow}>
                            <Text style={styles.modalTitle}>Add to Collection</Text>
                            <TouchableOpacity style={styles.cancelButton} onPress={() => setCollectionsModalVisible(false)} accessibilityLabel="Close">
                                <View style={styles.cancelCircle}>
                                    <X size={16} color={colors.text} />
                                </View>
                            </TouchableOpacity>
                        </View>

                        {!showCreateInput ? (
                            <TouchableOpacity style={styles.showCreateButton} onPress={() => setShowCreateInput(true)}>
                                <Text style={styles.showCreateText}>+ Create new collection</Text>
                            </TouchableOpacity>
                        ) : (
                            <View style={styles.newCollectionRow}>
                                <TextInput
                                    placeholder="New collection name"
                                    value={newCollectionName}
                                    onChangeText={setNewCollectionName}
                                    style={styles.newCollectionInput}
                                    placeholderTextColor={colors.textLight}
                                />
                                <TouchableOpacity style={styles.createButton} onPress={handleCreateAndAdd} disabled={creatingCollection}>
                                    <Text style={styles.createButtonText}>{creatingCollection ? '...' : 'Create'}</Text>
                                </TouchableOpacity>
                            </View>
                        )}
                        <FlatList
                            data={userCollections}
                            keyExtractor={(item) => item.id}
                            renderItem={({ item }) => {
                                const member = collectionMemberships[item.id];
                                return (
                                    <TouchableOpacity style={styles.collectionItem} onPress={() => handleToggleCollection(item)}>
                                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <Text style={styles.collectionItemText}>{item.name}</Text>
                                            <View style={[styles.iconCircle, member ? styles.iconCircleRemove : styles.iconCircleAdd]}>
                                                {member ? (
                                                    <Minus size={14} color="#fff" />
                                                ) : (
                                                    <Plus size={14} color="#fff" />
                                                )}
                                            </View>
                                        </View>
                                    </TouchableOpacity>
                                );
                            }}
                        />
                    </View>
                </View>
            </Modal>

            <ActionSheet visible={sheetVisible} title={sheetTitle} options={sheetOptions} onClose={() => setSheetVisible(false)} />
        </>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: { backgroundColor: c.surface, borderRadius: 10, marginBottom: 12, overflow: 'hidden', elevation: 2 },
    postHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 12 },
    uploaderInfo: { flexDirection: 'row', alignItems: 'center' },
    avatar: { width: 40, height: 40, borderRadius: 20, marginRight: 8 },
    uploaderName: { fontWeight: '700', color: c.text },
    coverImage: { width: '100%', height: 280 },
    content: { padding: 12 },
    title: { flex: 1, fontSize: 16, fontWeight: '700', marginBottom: 6, marginRight: 8 },
    author: { color: c.textLight, marginBottom: 6 },
    countText: { marginTop: 8, color: c.textLight },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'center', alignItems: 'center' },
    modalContent: { width: '90%', maxHeight: '80%', backgroundColor: c.surface, borderRadius: 12, padding: 16 },
    modalTitle: { fontSize: 18, fontWeight: '700', marginBottom: 8, color: c.text },
    collectionItem: { paddingVertical: 12, borderBottomWidth: 1, borderColor: c.border },
    collectionItemText: { fontSize: 16, color: c.text },
    newCollectionRow: { flexDirection: 'row', marginBottom: 8 },
    newCollectionInput: { flex: 1, backgroundColor: c.paper, paddingHorizontal: 12, borderRadius: 8, height: 42, color: c.text },
    createButton: { marginLeft: 8, backgroundColor: c.primary, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 8 },
    createButtonText: { color: '#fff', fontWeight: '600' },
    iconCircle: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
    iconCircleAdd: { backgroundColor: c.primary },
    iconCircleRemove: { backgroundColor: c.error },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
    actionButtonTop: { padding: 6, marginLeft: 8 },
    menuCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' },
    offlineBadge: { marginLeft: 4, width: 18, height: 18, borderRadius: 9, backgroundColor: c.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: c.surface },
    downloadProgressRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center' },
    progressBarBackground: { flex: 1, height: 6, backgroundColor: c.paper, borderRadius: 4, overflow: 'hidden' },
    progressBarFill: { height: 6, backgroundColor: c.primary },
    progressText: { marginLeft: 8, color: c.textLight, width: 40, textAlign: 'right' },
    modalTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
    cancelButton: { padding: 6 },
    cancelDownloadButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.error, justifyContent: 'center', alignItems: 'center', marginLeft: 12 },
    cancelCircle: { width: 36, height: 36, borderRadius: 18, backgroundColor: c.paper, justifyContent: 'center', alignItems: 'center', padding: 6 },
    headerMenuButton: { padding: 6 },
    showCreateButton: { paddingVertical: 12, paddingHorizontal: 12, marginBottom: 8 },
    showCreateText: { color: c.primary, fontWeight: '600', fontSize: 14 },
});

export default BookCardBase;

