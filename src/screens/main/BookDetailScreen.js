import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    Image,
    TouchableOpacity,
    Alert,
    TextInput,
    FlatList,
    Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as FileSystem from 'expo-file-system';
import { ArrowLeft, Download, Check, MoreVertical, X } from 'react-native-feather';
import colors from '../../styles/colors';
import Button from '../../components/common/Button';
import ExchangeUnlockModal from '../../components/ExchangeUnlockModal';
import { getCurrentUser } from '../../firebase/auth';
import { getUserProfile, getBook, subscribeReviews, addReview, deleteReview, recordDownload, deleteBook, updateBook } from '../../firebase/firestore';
import { avatarFor } from '../../utils/avatar';
import { removeLocalDownloadsForUser } from '../../utils/downloads';
import { DeviceEventEmitter } from 'react-native';
import { collection, doc, query, where, getDocs, onSnapshot, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { useTheme } from '../../context/ThemeContext';

const getBookFileName = (book) => {
    if (!book) return null;
    const fileUrl = book.bookUrl || book.fileUrl || (book.file && (book.file.url || book.file)) || '';
    if (!fileUrl) return null;
    let filename = fileUrl.split('/').pop().split('?')[0] || null;
    if (filename) {
        try {
            filename = decodeURIComponent(filename);
        } catch (e) {
            console.warn('Could not decode filename component:', filename);
        }
        if (!filename.toLowerCase().endsWith('.pdf')) {
            filename += '.pdf';
        }
    }
    return filename;
};

const BookDetailScreen = ({ route, navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const { mode } = useTheme();

    const paramBook = route.params?.book || null;
    const paramBookId = route.params?.bookId || paramBook?.id || null;
    const scrollToReviewId = route.params?.scrollToReviewId || null;
    const [book, setBook] = useState(paramBook);
    const bookId = paramBookId || (book && book.id) || null;
    const [loading, setLoading] = useState(true);

    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadProgress, setDownloadProgress] = useState(0);
    const [isDownloaded, setIsDownloaded] = useState(false);
    const [localUri, setLocalUri] = useState(null);
    const [unlockModalVisible, setUnlockModalVisible] = useState(false);
    const [uploadedCountForUser, setUploadedCountForUser] = useState(0);
    const [canDownloadImmediately, setCanDownloadImmediately] = useState(false);
    const downloadResumableRef = useRef(null);
    const downloadCancelledRef = useRef(false);
    const [reviews, setReviews] = useState([]);
    const [optionsVisible, setOptionsVisible] = useState(false);
    const [reviewActionVisible, setReviewActionVisible] = useState(false);
    const [selectedReview, setSelectedReview] = useState(null);
    const [reviewText, setReviewText] = useState('');
    const [rating, setRating] = useState(5);
    const [isSubmittingReview, setIsSubmittingReview] = useState(false);
    const [editModalVisible, setEditModalVisible] = useState(false);
    const [editingReview, setEditingReview] = useState(null);
    const [editReviewText, setEditReviewText] = useState('');
    const [editRating, setEditRating] = useState(5);
    const [descriptionExpanded, setDescriptionExpanded] = useState(false);
    const initialAvatar = avatarFor(book);
    const [uploaderAvatar, setUploaderAvatar] = useState(initialAvatar);
    const uploaderAvatarCache = React.useRef({});
    const [isEditingBook, setIsEditingBook] = useState(false);
    const [editTitle, setEditTitle] = useState(book?.title || '');
    const [editAuthor, setEditAuthor] = useState(book?.author || '');
    const [editDescription, setEditDescription] = useState(book?.description || '');
    const [editGenre, setEditGenre] = useState(book?.genre || '');
    const [isSavingEdit, setIsSavingEdit] = useState(false);
    const reviewListRef = useRef(null);
    const resolveFileUrl = (b) => {
        if (!b) return '';
        return b.bookUrl || b.fileUrl || (b.file && (b.file.url || b.file)) || b.url || '';
    };

    // Always hide parent tab bar while on Book Detail screen
    useEffect(() => {
        const parent = navigation.getParent();
        if (!parent) return;

        parent.setOptions({
            tabBarStyle: { display: 'none' },
        });

        return () => {
            const isDark = mode === 'dark';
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
        };
    }, [navigation, mode]);

    useEffect(() => {
        if (!paramBook && paramBookId) loadBook();
    }, [paramBookId]);

    useEffect(() => {
        let unsub = null;
        if (paramBookId) {
            const ref = doc(db, 'books', paramBookId);
            unsub = onSnapshot(ref, (snap) => {
                if (snap.exists()) {
                    const data = snap.data();
                    console.log('[BookDetailScreen LIVE] Book update:', {
                        id: snap.id,
                        title: data.title,
                        averageRating: data.averageRating,
                        reviewCount: data.reviewCount,
                        downloadCount: data.downloadCount
                    });
                    setBook(prev => ({ ...(prev || {}), ...data, id: snap.id }));
                }
            }, (e) => console.error('book onSnapshot error', e));
        }
        return () => { if (unsub) unsub(); };
    }, [paramBookId]);




    // Subscribe to reviews in real-time
    useEffect(() => {
        let unsubReviews = null;
        if (bookId) {
            unsubReviews = subscribeReviews(bookId, (rs) => setReviews(rs));
        }
        return () => { if (unsubReviews) unsubReviews(); };
    }, [bookId]);

    // Scroll to a specific review when scrollToReviewId is provided
    useEffect(() => {
        if (scrollToReviewId && reviews.length > 0 && reviewListRef.current) {
            const index = reviews.findIndex(r => r.id === scrollToReviewId);
            if (index >= 0) {
                setTimeout(() => {
                    reviewListRef.current?.scrollToIndex({ index, animated: true });
                }, 300);
            }
        }
    }, [scrollToReviewId, reviews]);

    // Resolve uploader avatar from users collection when missing on the book object
    useEffect(() => {
        let mounted = true;
        const tryResolve = async () => {
            const placeholder = 'https://via.placeholder.com/100';
            const initial = avatarFor(book);
            if ((!initial || initial === placeholder) && book?.uploaderId) {
                const cached = uploaderAvatarCache.current[book.uploaderId];
                if (cached) {
                    if (mounted) setUploaderAvatar(cached);
                    return;
                }

                try {
                    const profile = await getUserProfile(book.uploaderId);
                    const resolved = avatarFor(profile);
                    if (resolved && resolved !== placeholder) {
                        uploaderAvatarCache.current[book.uploaderId] = resolved;
                        if (mounted) setUploaderAvatar(resolved);
                        return;
                    }
                } catch (e) {
                    // ignore
                }
            }

            if (mounted) setUploaderAvatar(initial);
        };

        tryResolve();
        return () => { mounted = false; };
    }, [book?.uploaderId, book?.id]);

    // check if this book is already downloaded locally (persistent storage for offline reading)
    useEffect(() => {
        const checkLocal = async () => {
            try {
                const fileUrl = book?.bookUrl || book?.fileUrl || (book && book.file && book.file.url) || '';
                if (!fileUrl) return;
                let filename = fileUrl.split('/').pop().split('?')[0] || null;
                if (!filename) return;
                if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf';
                // Use documentDirectory for persistent offline storage (survives cache clear)
                const localPath = `${FileSystem.documentDirectory}books/${filename}`;
                const info = await FileSystem.getInfoAsync(localPath);
                if (info.exists) {
                    setIsDownloaded(true);
                    const normalized = localPath.startsWith('file://') ? localPath : (localPath.startsWith('/') ? `file://${localPath}` : localPath);
                    setLocalUri(normalized);
                    console.log('Book available offline:', filename);
                } else {
                    setIsDownloaded(false);
                    setLocalUri(null);
                }
            } catch (e) {
                console.error('checkLocal error', e);
            }
        };
        checkLocal();
    }, [book?.bookUrl, book?.fileUrl, book?.file]);

    // Cleanup any in-progress resumable download when unmounting
    useEffect(() => {
        return () => {
            if (downloadResumableRef && downloadResumableRef.current) {
                try {
                    if (typeof downloadResumableRef.current.pauseAsync === 'function') {
                        downloadResumableRef.current.pauseAsync();
                    }
                } catch (e) {
                    // ignore
                }
                downloadResumableRef.current = null;
            }
        };
    }, []);

    const handleCancelDownload = async () => {
        try {
            if (downloadResumableRef && downloadResumableRef.current) {
                console.log('Cancelling download...');
                downloadCancelledRef.current = true;
                if (typeof downloadResumableRef.current.pauseAsync === 'function') {
                    await downloadResumableRef.current.pauseAsync();
                }
                downloadResumableRef.current = null;
                setIsDownloading(false);
                setDownloadProgress(0);
            }
        } catch (e) {
            console.warn('handleCancelDownload error', e);
        }
    };

    const loadBook = async () => {
        try {
            if (!paramBookId) return;
            const bookData = await getBook(paramBookId);
            setBook(bookData);

            // (likes removed) skip checking like state
        } catch (error) {
            console.error('Error loading book:', error);
        } finally {
            setLoading(false);
        }
    };

    // like functionality removed

    const handleDownload = async () => {
        if (!book) {
            Alert.alert('Error', 'Book not available');
            return;
        }

        // Require login
        const user = getCurrentUser();
        if (!user) {
            Alert.alert('Login required', 'Please sign in to download books');
            return;
        }

        try {
            // Determine uploader/re-download state
            const isUploader = user.uid === book.uploaderId;

            // Check if user has already downloaded this book before (already unlocked)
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

            // Free download if uploader OR already unlocked/downloaded - download directly, no modal
            if (isUploader || isUnlocked) {
                // Allow immediate download without showing modal
                await startDownload();
                return;
            }

            // For new downloads: check credits first
            // Get profile (booksUploaded and downloadCredits)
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

            // If user has credits, download directly without showing modal
            if (hasCredits) {
                // User has unused credits - allow immediate download
                await startDownload();
                return;
            }

            // No credits available - show donate/progress modal
            // Calculate display progress (based on remaining uploads needed)
            let progress = 0;
            if (booksUploaded && typeof booksUploaded === 'number') {
                progress = booksUploaded % required;
            }
            const canNow = (booksUploaded || 0) >= required;

            setUploadedCountForUser(progress);
            setCanDownloadImmediately(canNow);
            setUnlockModalVisible(true);

            // Only allow download if they've uploaded enough (they should have credits, but show modal anyway)
            if (canNow) {
                // They have enough uploads but no credits - might have used them all
                // Modal will show and allow download
                return;
            }

            // Block download - need more uploads
            return;
        } catch (e) {
            console.warn('Failed to verify download eligibility', e);
            Alert.alert('Error', 'Could not verify download requirement. Try again later.');
            return;
        }
        return;
    };

    // startDownload will be invoked when user confirms download in modal
    const startDownload = async () => {
        setUnlockModalVisible(false);

        if (!book) return;

        // if already downloaded, open local file using system share/linking (works in Expo Go)
        if (isDownloaded && localUri) {
            await openPdf({ isLocal: true, localUri, fileName: book.title });
            return;
        }

        setIsDownloading(true);
        setDownloadProgress(0);
        downloadCancelledRef.current = false;

        try {
            // Get the download URL
            const bookUrl = book?.bookUrl;
            if (!bookUrl) {
                Alert.alert('Error', 'Book URL not available');
                setIsDownloading(false);
                return;
            }

            // prepare filename and destination (use documentDirectory for persistent offline storage)
            let filename = bookUrl.split('/').pop().split('?')[0] || `book_${Date.now()}`;
            if (!filename.toLowerCase().endsWith('.pdf')) filename += '.pdf';
            const booksDir = `${FileSystem.documentDirectory}books`;

            // ensure directory exists
            const dirInfo = await FileSystem.getInfoAsync(booksDir);
            if (!dirInfo.exists) {
                await FileSystem.makeDirectoryAsync(booksDir, { intermediates: true });
            }

            const dest = `${booksDir}/${filename}`;

            // download with progress using a resumable
            const existing = await FileSystem.getInfoAsync(dest);
            let localPath = null;
            if (!existing.exists) {
                console.log('Downloading book for offline reading (with progress):', filename);
                const downloadResumable = FileSystem.createDownloadResumable(
                    bookUrl,
                    dest,
                    {},
                    (progress) => {
                        try {
                            const p = progress.totalBytesExpectedToWrite > 0 ? (progress.totalBytesWritten / progress.totalBytesExpectedToWrite) : 0;
                            setDownloadProgress(p);
                        } catch (e) { }
                    }
                );

                // keep ref so we can pause/cleanup on unmount
                downloadResumableRef.current = downloadResumable;

                const result = await downloadResumable.downloadAsync();
                // clear ref after completion
                downloadResumableRef.current = null;
                localPath = result.uri;
                console.log('Download complete, book saved to persistent storage');
            } else {
                // already exists locally
                localPath = dest;
                setDownloadProgress(1);
                setIsDownloaded(true);
            }

            // normalize and set local URI
            if (localPath) {
                const normalizedLocal = localPath && (localPath.startsWith('file://') ? localPath : (localPath.startsWith('/') ? `file://${localPath}` : localPath));
                setIsDownloaded(true);
                setLocalUri(normalizedLocal);
            }

            try {
                const userInner = getCurrentUser();
                if (userInner) {
                    await recordDownload(book.id || paramBookId, userInner.uid, { title: book.title, fileSize: book.fileSize || 0, fileName: filename, localPath: dest });

                    try {
                        // Persist local download metadata (cover + title + mapping)
                        const { saveLocalDownload } = require('../../utils/downloads');
                        await saveLocalDownload(book, userInner.uid, { fileName: filename, localPath: dest, title: book.title, coverUrl: book.coverUrl });
                    } catch (err) {
                        console.warn('saveLocalDownload failed', err);
                    }
                    await updateDoc(bookRef, { lastAccessedAt: serverTimestamp() });
                }
            } catch (e) {
                console.warn('recordDownload failed', e);
            }

            setIsDownloading(false);
            Alert.alert('Downloaded', 'Book is ready offline');

        } catch (error) {
            // Don't show error if download was intentionally cancelled
            if (downloadCancelledRef.current) {
                console.log('Download was cancelled by user');
                return;
            }
            console.error('Download error:', error);
            Alert.alert('Error', `Failed to download PDF: ${error.message || 'Unknown error'}`);
            setIsDownloading(false);
            setDownloadProgress(0);
            return;
        }
    };

    const handleDeleteDownload = async () => {
        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Login required', 'Please login to delete downloads');
                return;
            }

            Alert.alert('Delete Download', 'Are you sure you want to delete the downloaded file?', [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete', style: 'destructive', onPress: async () => {
                        try {
                            const res = await removeLocalDownloadsForUser(book, user.uid);
                            try { DeviceEventEmitter.emit('downloads:changed', { bookId: book.id, userId: user.uid }); } catch (e) { }
                            setIsDownloaded(false);
                            setLocalUri(null);
                            if ((res.deletedFiles || []).length > 0) {
                                Alert.alert('Deleted', 'Downloaded file removed');
                            } else {
                                Alert.alert('Deleted', 'No local file found; download records removed if any');
                            }
                        } catch (e) {
                            console.error('Delete error', e);
                            Alert.alert('Error', 'Failed to delete downloaded file');
                        }
                    }
                }
            ]);
        } catch (e) {
            console.error('handleDeleteDownload error', e);
            Alert.alert('Error', 'Failed to delete file');
        }
    };

    const openPdf = async ({ isLocal = false, localUri = null, fileUrl = null, fileName = '' } = {}) => {
        try {
            // Navigate to in-app PDF viewer instead of external apps
            navigation.navigate('PDFViewer', {
                isLocal,
                localUri,
                fileUrl,
                bookUrl: fileUrl || localUri,
                bookTitle: fileName || book?.title || 'PDF',
            });
        } catch (err) {
            console.error('openPdf error:', err);
            Alert.alert('Error Opening File', `An unexpected error occurred: ${err.message}`);
        }
    };

    const handleAddReview = async () => {
        const user = getCurrentUser();
        if (!user) {
            Alert.alert('Login Required', 'Please login to review books');
            return;
        }
        if (!reviewText || !reviewText.trim()) return;

        // Check if user already has a review with same text (anti-spam)
        const trimmedText = reviewText.trim();
        const isDuplicate = reviews.some(r => r.userId === user.uid && r.text === trimmedText);
        if (isDuplicate) {
            Alert.alert('Duplicate Review', 'You already have a review with this text. Please write something different or edit your existing review.');
            return;
        }

        setIsSubmittingReview(true);
        try {
            await addReview(bookId || (book && book.id), user.uid, trimmedText, rating);
            setReviewText('');
            setRating(5);
        } catch (err) {
            Alert.alert('Error', 'Failed to post review');
        } finally {
            setIsSubmittingReview(false);
        }
    };

    const handleDeleteReview = async (review) => {
        const user = getCurrentUser();
        if (!user) {
            Alert.alert('Login Required', 'Please login to delete reviews');
            return;
        }

        if (review.userId !== user.uid) {
            Alert.alert('Not authorized', 'You can only delete your own reviews');
            return;
        }

        Alert.alert(
            'Delete Review',
            'Are you sure you want to delete this review?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            const res = await deleteReview(review.id, user.uid);
                            if (!res.success) {
                                Alert.alert('Error', res.error || 'Failed to delete review');
                            }
                        } catch (err) {
                            Alert.alert('Error', 'Failed to delete review');
                        }
                    }
                }
            ]
        );
    };

    const handleEditReviewSubmit = async () => {
        if (!editingReview) return;
        if (!editReviewText || !editReviewText.trim()) {
            Alert.alert('Error', 'Review text cannot be empty');
            return;
        }

        setIsSubmittingReview(true);
        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Login Required', 'Please login to edit reviews');
                return;
            }

            // Delete old review and create new one with updated text/rating
            await deleteReview(editingReview.id, user.uid);
            await addReview(bookId || (book && book.id), user.uid, editReviewText.trim(), editRating);

            setEditModalVisible(false);
            setEditingReview(null);
            setEditReviewText('');
            setEditRating(5);
        } catch (err) {
            Alert.alert('Error', 'Failed to update review');
        } finally {
            setIsSubmittingReview(false);
        }
    };

    const openFile = async (fileUri) => {
        try {
            // Open in-app PDF viewer instead of external apps
            navigation.navigate('PDFViewer', {
                bookUrl: fileUri,
                bookTitle: book.title || 'PDF',
            });
        } catch (error) {
            Alert.alert('Error', 'Could not open file');
        }
    };

    // Share disabled
    // const handleShare = async () => {
    //     try {
    //         const shareUrl = book?.fileUrl || book?.bookUrl || book?.file?.url || book?.fileUrl;
    //         await Share.share({
    //             message: `Check out "${book.title}" by ${book.author} on Deja Vu! ${shareUrl || ''}`,
    //             url: shareUrl,
    //             title: book.title,
    //         });
    //     } catch (error) {
    //         Alert.alert('Error', 'Failed to share book');
    //     }
    // };

    const handleDelete = async () => {
        const user = getCurrentUser();
        if (!user) {
            Alert.alert('Login Required', 'Please login to delete this book');
            return;
        }

        if (book.uploaderId !== user.uid) {
            Alert.alert('Not Authorized', 'Only the uploader can delete this book');
            return;
        }

        Alert.alert(
            'Delete Book',
            'Are you sure you want to permanently delete this book? This action cannot be undone.',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            // First, attempt to delete local downloaded files for this user.
                            // This is an optimistic cleanup and won't block the book deletion.
                            try {
                                await removeLocalDownloadsForUser(book, user.uid);
                            } catch (e) {
                                console.warn('Local file cleanup failed during book deletion:', e);
                            }

                            // Proceed to delete the book from Firestore.
                            const res = await deleteBook(bookId, user.uid);
                            if (res.success) {
                                Alert.alert('Book Deleted', 'The book has been successfully deleted.');
                                navigation.goBack();
                            } else {
                                Alert.alert('Deletion Failed', res.error || 'Could not delete the book at this time.');
                            }
                        } catch (err) {
                            console.error('handleDelete error:', err);
                            Alert.alert('Error', `An unexpected error occurred during deletion: ${err.message}`);
                        }
                    }
                }
            ]
        );
    };

    const handleSaveBookEdit = async () => {
        if (!editTitle.trim() || !editAuthor.trim() || !editDescription.trim() || !editGenre.trim()) {
            Alert.alert('Validation', 'Please fill in all fields');
            return;
        }

        setIsSavingEdit(true);
        try {
            const res = await updateBook(bookId, {
                title: editTitle.trim(),
                author: editAuthor.trim(),
                description: editDescription.trim(),
                genre: editGenre.trim(),
            });

            if (res.success) {
                Alert.alert('Saved', 'Book details updated successfully');
                setIsEditingBook(false);
                // Update local state
                setBook(prev => ({
                    ...prev,
                    title: editTitle.trim(),
                    author: editAuthor.trim(),
                    description: editDescription.trim(),
                    genre: editGenre.trim(),
                }));
            } else {
                Alert.alert('Error', res.error || 'Failed to save changes');
            }
        } catch (err) {
            console.error('handleSaveBookEdit error:', err);
            Alert.alert('Error', err.message || 'An error occurred');
        } finally {
            setIsSavingEdit(false);
        }
    };


    if (loading) {
        return (
            <SafeAreaView style={globalStyles.container}>
                <View style={styles.loadingContainer}>
                    <Text>Loading...</Text>
                </View>
            </SafeAreaView>
        );
    }

    if (!book) {
        return (
            <SafeAreaView style={globalStyles.container}>
                <View style={styles.errorContainer}>
                    <Text style={styles.errorText}>Book not found</Text>
                    <Button
                        title="Go Back"
                        onPress={() => navigation.goBack()}
                        variant="outline"
                    />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={globalStyles.container}>
            {/* Header (fixed) */}
            <View style={styles.header}>
                <TouchableOpacity
                    style={styles.backButton}
                    onPress={() => navigation.goBack()}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Book Details</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <TouchableOpacity style={[styles.shareButton, { marginLeft: 8 }]} onPress={() => { console.log('toggle options ->', !optionsVisible); setOptionsVisible(!optionsVisible); }}>
                        <MoreVertical size={24} color={colors.text} />
                    </TouchableOpacity>
                </View>
            </View>

            {optionsVisible && (
                <>
                    <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setOptionsVisible(false)} pointerEvents="auto" />
                    <View style={styles.optionsMenu}>
                        {isDownloaded && (
                            <TouchableOpacity style={styles.optionItem} onPress={async () => {
                                setOptionsVisible(false);
                                try {
                                    if (localUri) {
                                        await openPdf({ isLocal: true, localUri, fileName: book.title });
                                    } else {
                                        const url = resolveFileUrl(book);
                                        if (url) await openPdf({ fileUrl: url, fileName: book.title });
                                        else Alert.alert('Error', 'No file URL or local path provided');
                                    }
                                } catch (e) {
                                    console.error('Open from options failed', e);
                                }
                            }}>
                                <Text style={styles.optionText}>Open</Text>
                            </TouchableOpacity>
                        )}

                        {!isDownloaded && (
                            <TouchableOpacity style={styles.optionItem} onPress={async () => { setOptionsVisible(false); try { await handleDownload(); } catch (e) { console.error('Download from options failed', e); } }}>
                                <Text style={styles.optionText}>Download</Text>
                            </TouchableOpacity>
                        )}

                        {isDownloaded && (
                            <TouchableOpacity style={styles.optionItem} onPress={async () => { setOptionsVisible(false); try { await handleDeleteDownload(); } catch (e) { console.error('Delete download from options failed', e); } }}>
                                <Text style={[styles.optionText, { color: colors.error }]}>Delete Download</Text>
                            </TouchableOpacity>
                        )}

                        {getCurrentUser()?.uid === book?.uploaderId && (
                            <TouchableOpacity style={styles.optionItem} onPress={() => { setOptionsVisible(false); setIsEditingBook(true); setEditTitle(book?.title || ''); setEditAuthor(book?.author || ''); setEditDescription(book?.description || ''); setEditGenre(book?.genre || ''); }}>
                                <Text style={styles.optionText}>Edit Book</Text>
                            </TouchableOpacity>
                        )}

                        {getCurrentUser()?.uid === book?.uploaderId && (
                            <TouchableOpacity style={styles.optionItem} onPress={async () => { setOptionsVisible(false); try { await handleDelete(); } catch (e) { console.error('Delete book from options failed', e); } }}>
                                <Text style={[styles.optionText, { color: colors.error }]}>Delete Book</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </>
            )}

            <ExchangeUnlockModal
                visible={unlockModalVisible}
                onClose={() => setUnlockModalVisible(false)}
                uploadedCount={uploadedCountForUser}
                required={3}
                canDownload={canDownloadImmediately}
                onDownload={() => startDownload()}
                onGoUpload={() => { setUnlockModalVisible(false); navigation.navigate('UploadTab'); }}
            />

            {/* Edit book modal */}
            <Modal visible={isEditingBook} transparent animationType="slide">
                <SafeAreaView style={styles.editModalContainer}>
                    <View style={styles.editModalHeader}>
                        <TouchableOpacity onPress={() => setIsEditingBook(false)}>
                            <Text style={styles.editModalCancel}>Cancel</Text>
                        </TouchableOpacity>
                        <Text style={styles.editModalTitle}>Edit Book</Text>
                        <TouchableOpacity onPress={handleSaveBookEdit} disabled={isSavingEdit}>
                            <Text style={[styles.editModalSave, isSavingEdit && { opacity: 0.5 }]}>{isSavingEdit ? 'Saving...' : 'Save'}</Text>
                        </TouchableOpacity>
                    </View>
                    <ScrollView style={styles.editModalContent} showsVerticalScrollIndicator={false}>
                        <View style={styles.editField}>
                            <Text style={styles.editLabel}>Title</Text>
                            <TextInput
                                style={styles.editInput}
                                value={editTitle}
                                onChangeText={setEditTitle}
                                placeholder="Enter title"
                                editable={!isSavingEdit}
                                placeholderTextColor={colors.textLight}
                            />
                        </View>
                        <View style={styles.editField}>
                            <Text style={styles.editLabel}>Author</Text>
                            <TextInput
                                style={styles.editInput}
                                value={editAuthor}
                                onChangeText={setEditAuthor}
                                placeholder="Enter author"
                                editable={!isSavingEdit}
                                placeholderTextColor={colors.textLight}
                            />
                        </View>
                        <View style={styles.editField}>
                            <Text style={styles.editLabel}>Description</Text>
                            <TextInput
                                style={[styles.editInput, { minHeight: 100 }]}
                                value={editDescription}
                                onChangeText={setEditDescription}
                                placeholder="Enter description"
                                multiline
                                editable={!isSavingEdit}
                                placeholderTextColor={colors.textLight}
                            />
                        </View>
                        <View style={styles.editField}>
                            <Text style={styles.editLabel}>Genre</Text>
                            <View style={styles.genreRow}>
                                {['Fiction', 'Non-Fiction', 'Mystery', 'Sci-Fi'].map((g) => (
                                    <TouchableOpacity
                                        key={g}
                                        style={[styles.genreChip, editGenre === g && styles.genreChipActive]}
                                        onPress={() => setEditGenre(g)}
                                        disabled={isSavingEdit}
                                    >
                                        <Text style={[styles.genreChipText, editGenre === g && styles.genreChipTextActive]}>
                                            {g}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        </View>
                    </ScrollView>
                </SafeAreaView>
            </Modal>

            {/* Review actions dropdown */}
            {reviewActionVisible && selectedReview && (
                <>
                    <TouchableOpacity style={styles.sheetOverlay} activeOpacity={1} onPress={() => setReviewActionVisible(false)} pointerEvents="auto" />
                    <View style={styles.optionsMenu}>
                        {getCurrentUser()?.uid === selectedReview.userId && (
                            <TouchableOpacity style={styles.optionItem} onPress={() => {
                                setReviewActionVisible(false);
                                setEditingReview(selectedReview);
                                setEditReviewText(selectedReview.text);
                                setEditRating(selectedReview.rating || 5);
                                setEditModalVisible(true);
                            }}>
                                <Text style={styles.optionText}>Edit</Text>
                            </TouchableOpacity>
                        )}
                        <TouchableOpacity style={styles.optionItem} onPress={() => {
                            setReviewActionVisible(false);
                            Alert.alert('Report Review', 'Thank you for reporting. Our team will review this.');
                        }}>
                            <Text style={styles.optionText}>Report</Text>
                        </TouchableOpacity>
                        {getCurrentUser()?.uid === selectedReview.userId && (
                            <TouchableOpacity style={styles.optionItem} onPress={() => {
                                setReviewActionVisible(false);
                                handleDeleteReview(selectedReview);
                            }}>
                                <Text style={[styles.optionText, { color: colors.error }]}>Delete</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </>
            )}

            {/* Edit Review Modal */}
            <Modal visible={editModalVisible} transparent animationType="fade" onRequestClose={() => setEditModalVisible(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.editReviewModal}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                            <Text style={styles.editModalTitle}>Edit Review</Text>
                            <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                                <X size={24} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <View style={styles.ratingContainer}>
                            {[...Array(5)].map((_, i) => (
                                <TouchableOpacity key={i} onPress={() => setEditRating(i + 1)}>
                                    <Text style={{ fontSize: 24, color: i < editRating ? colors.primary : colors.textLight }}>★</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <TextInput
                            value={editReviewText}
                            onChangeText={setEditReviewText}
                            placeholder="Write your review..."
                            style={styles.reviewInput}
                            multiline
                            placeholderTextColor={colors.textLight}
                        />

                        <View style={{ flexDirection: 'row', gap: 10 }}>
                            <TouchableOpacity style={[styles.editModalButton, { flex: 1, backgroundColor: colors.border }]} onPress={() => setEditModalVisible(false)}>
                                <Text style={{ color: colors.text, fontWeight: '600' }}>Cancel</Text>
                            </TouchableOpacity>
                            <TouchableOpacity style={[styles.editModalButton, { flex: 1, backgroundColor: colors.primary }]} onPress={handleEditReviewSubmit} disabled={isSubmittingReview}>
                                <Text style={{ color: '#fff', fontWeight: '600' }}>{isSubmittingReview ? 'Saving...' : 'Save'}</Text>
                            </TouchableOpacity>
                        </View>
                    </View>
                </View>
            </Modal>

            <ScrollView showsVerticalScrollIndicator={false}>

                {/* Book Cover & Info */}
                {/* Post-like header */}
                <View style={styles.postHeader}>
                    <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: book.uploaderId })}>
                        <Image source={{ uri: uploaderAvatar }} style={styles.avatar} />
                    </TouchableOpacity>
                    <View style={styles.postHeaderInfo}>
                        <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: book.uploaderId })}>
                            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                <Text style={styles.uploaderName}>{book?.uploaderName || book?.uploader || 'Anonymous'}</Text>
                                <Text style={styles.viewIndicator}>›</Text>
                            </View>
                        </TouchableOpacity>
                        <Text style={styles.postTime}>{(book.createdAt && book.createdAt.seconds) ? new Date(book.createdAt.seconds * 1000).toLocaleString() : ''}</Text>
                    </View>
                </View>

                {/* Cover image */}
                <Image
                    source={{ uri: book.coverUrl || book.coverImage || 'https://via.placeholder.com/600x800' }}
                    style={styles.coverLarge}
                />

                {/* Title row with inline actions */}
                <View style={styles.titleRow}>
                    <Text style={styles.bookTitle} numberOfLines={1} ellipsizeMode="tail">{book.title}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                        {isDownloaded && (
                            <View style={styles.offlineMarkCircle} accessible accessibilityLabel="Available offline">
                                <Check size={14} color="#fff" />
                            </View>
                        )}
                        {!isDownloaded && (
                            <TouchableOpacity
                                style={styles.actionButton}
                                onPress={handleDownload}
                                disabled={isDownloading}
                            >
                                <Download size={20} color={colors.text} />
                            </TouchableOpacity>
                        )}
                        {isDownloaded && (
                            <TouchableOpacity
                                style={styles.actionButton}
                                onPress={() => openPdf({ isLocal: true, localUri, fileName: book.title })}
                            >
                                <Download size={20} color={colors.text} />
                            </TouchableOpacity>
                        )}
                    </View>
                </View>

                {/* Download progress (details page) */}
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

                {/* Caption / description */}
                <View style={styles.captionContainer}>
                    <Text style={styles.uploaderName}>{book?.uploaderName || book?.uploader || 'Anonymous'}</Text>
                    {book?.description || book?.caption || book?.summary ? (
                        <>
                            <Text
                                style={styles.description}
                                numberOfLines={descriptionExpanded ? 0 : 2}
                            >
                                {book.description || book.caption || book.summary}
                            </Text>
                            {(book.description || book.caption || book.summary)?.length > 50 && (
                                <TouchableOpacity onPress={() => setDescriptionExpanded(!descriptionExpanded)}>
                                    <Text style={styles.seeMore}>
                                        {descriptionExpanded ? 'See less' : 'See more...'}
                                    </Text>
                                </TouchableOpacity>
                            )}
                        </>
                    ) : (
                        <Text style={[styles.description, { color: colors.textLight }]}>
                            No description available
                        </Text>
                    )}
                </View>

                {/* Reaction counts */}
                <View style={styles.reactionRow}>
                    {reviews.length > 0 && (
                        <Text style={styles.countText}>
                            {(reviews.reduce((sum, r) => sum + (r.rating || 0), 0) / reviews.length).toFixed(1)} ⭐
                        </Text>
                    )}
                    <Text style={styles.countText}>{reviews.length} Reviews</Text>
                    <Text style={styles.countText}>{book.downloadCount || 0} Downloads</Text>
                </View>


                {/* Review input */}
                <View style={styles.reviewInputContainer}>
                    <View style={styles.ratingContainer}>
                        {[...Array(5)].map((_, i) => (
                            <TouchableOpacity key={i} onPress={() => setRating(i + 1)}>
                                <Text style={{ fontSize: 24, color: i < rating ? colors.primary : colors.textLight }}>★</Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                    <TextInput
                        value={reviewText}
                        onChangeText={setReviewText}
                        placeholder="Write a review..."
                        style={styles.reviewInput}
                        multiline
                        placeholderTextColor={colors.textLight}
                    />
                    <Button title={isSubmittingReview ? 'Posting...' : 'Post'} onPress={handleAddReview} disabled={isSubmittingReview} />
                </View>

                {/* Reviews list */}
                <>
                    <Text style={styles.sectionTitle}>Reviews</Text>
                    {reviews.length > 0 ? (
                        <FlatList
                            ref={reviewListRef}
                            data={reviews}
                            keyExtractor={(r) => r.id}
                            renderItem={({ item }) => (
                                <View style={styles.reviewItem}>
                                    <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: item.userId })}>
                                        <Image source={{ uri: avatarFor(item) }} style={styles.avatarSmall} />
                                    </TouchableOpacity>
                                    <View style={styles.reviewBody}>
                                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                                            <TouchableOpacity onPress={() => navigation.navigate('UserProfile', { userId: item.userId })}>
                                                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                                    <Text style={{ fontWeight: '600', color: colors.text }}>{item.displayName || 'User'}</Text>
                                                    <Text style={styles.viewIndicator}>›</Text>
                                                </View>
                                            </TouchableOpacity>
                                            <TouchableOpacity onPress={() => {
                                                setSelectedReview(item);
                                                setReviewActionVisible(true);
                                            }} style={{ padding: 6 }}>
                                                <Text style={{ color: colors.text, fontWeight: '600' }}>•••</Text>
                                            </TouchableOpacity>
                                        </View>
                                        <View style={{ flexDirection: 'row', marginVertical: 4 }}>
                                            {[...Array(5)].map((_, i) => (
                                                <Text key={i} style={{ fontSize: 16, color: i < (item.rating || 5) ? colors.primary : colors.textLight }}>
                                                    ★
                                                </Text>
                                            ))}
                                        </View>
                                        <Text style={styles.reviewText}>{item.text}</Text>
                                        <Text style={styles.reviewMeta}>{(item.createdAt && item.createdAt.seconds) ? new Date(item.createdAt.seconds * 1000).toLocaleString() : ''}</Text>
                                    </View>
                                </View>
                            )}
                            scrollEnabled={false}
                            style={{ marginBottom: 12 }}
                        />
                    ) : (
                        <View style={{ paddingHorizontal: 16, paddingVertical: 20, alignItems: 'center' }}>
                            <Text style={{ color: colors.textLight, fontSize: 14 }}>No reviews yet</Text>
                        </View>
                    )}
                </>


                {/* (Moved description earlier; stats shown in reaction row) */}

                {/* Tags */}
                {book.tags && book.tags.length > 0 && (
                    <View style={styles.section}>
                        <Text style={styles.sectionTitle}>Tags</Text>
                        <View style={styles.tagsContainer}>
                            {book.tags.map((tag, index) => (
                                <View key={index} style={styles.tag}>
                                    <Text style={styles.tagText}>{tag}</Text>
                                </View>
                            ))}
                        </View>
                    </View>
                )}

                {/* Download action moved into action row above; removed duplicate actions */}

                {/* Community Note */}
                <View style={styles.communityNote}>
                    <Text style={styles.noteTitle}>📚 Community Shared</Text>
                    <Text style={styles.noteText}>
                        This book was generously shared by a community member.
                        Remember to share books you enjoy too!
                    </Text>
                </View>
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
    },
    backButton: {
        padding: 8,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    dropdownIconButton: { padding: 12 },
    deleteButton: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 8,
        backgroundColor: colors.error + '10',
    },
    deleteButtonText: {
        color: colors.error,
        fontWeight: '600',
    },
    shareButton: {
        padding: 8,
    },
    loadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    errorText: {
        fontSize: 18,
        color: colors.textLight,
        marginBottom: 20,
    },
    bookHeader: {
        paddingHorizontal: 16,
        paddingVertical: 20,
        flexDirection: 'row',
    },
    bookCover: {
        width: 120,
        height: 160,
        borderRadius: 12,
        backgroundColor: colors.border,
    },
    bookInfo: {
        flex: 1,
    },
    bookTitle: {
        fontSize: 22,
        fontWeight: 'bold',
        color: colors.text,
        marginBottom: 4,
    },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginVertical: 8 },
    offlineMarkCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', marginLeft: 8 },
    downloadProgressRow: { marginTop: 8, flexDirection: 'row', alignItems: 'center', marginHorizontal: 16 },
    progressBarBackground: { flex: 1, height: 6, backgroundColor: colors.paper, borderRadius: 4, overflow: 'hidden' },
    progressBarFill: { height: 6, backgroundColor: colors.primary },
    progressText: { marginLeft: 8, color: colors.textLight, width: 48, textAlign: 'right' },
    bookAuthor: {
        fontSize: 16,
        color: colors.textLight,
        marginBottom: 16,
    },
    bookMeta: {
        flexDirection: 'row',
    },
    metaItem: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    metaText: {
        fontSize: 14,
        color: colors.textLight,
    },
    statsContainer: {
        flexDirection: 'row',
        backgroundColor: colors.surface,
        marginHorizontal: 16,
        borderRadius: 12,
        padding: 20,
        marginBottom: 24,
    },
    statItem: {
        flex: 1,
        alignItems: 'center',
    },
    statNumber: {
        fontSize: 20,
        fontWeight: 'bold',
        color: colors.text,
        marginTop: 8,
        marginBottom: 4,
    },
    statLabel: {
        fontSize: 12,
        color: colors.textLight,
    },
    section: {
        paddingHorizontal: 16,
        marginBottom: 24,
    },
    sectionTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 12,
    },
    description: {
        fontSize: 16,
        color: colors.text,
        lineHeight: 24,
    },
    seeMore: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '600',
        marginTop: 8,
    },
    tagsContainer: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    tag: {
        backgroundColor: colors.primary + '20',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 16,
    },
    tagText: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '500',
    },
    actionsContainer: {
        paddingHorizontal: 16,
        marginBottom: 32,
    },
    likedButton: {
        backgroundColor: colors.error + '20',
        borderColor: colors.error,
    },
    actionButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    likedButtonText: {
        color: colors.error,
    },
    downloadButton: {
        marginTop: 8,
    },
    communityNote: {
        backgroundColor: colors.paper,
        marginHorizontal: 16,
        borderRadius: 12,
        padding: 20,
        marginBottom: 32,
    },
    noteTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.primary,
        marginBottom: 8,
    },
    noteText: {
        fontSize: 14,
        color: colors.text,
        lineHeight: 20,
    },
    // new styles
    postHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: colors.border,
    },
    postHeaderInfo: {
        marginLeft: 12,
    },
    uploaderName: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    postTime: {
        fontSize: 12,
        color: colors.textLight,
        marginTop: 2,
    },
    coverLarge: {
        width: '100%',
        height: 420,
        backgroundColor: colors.border,
    },
    captionContainer: {
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    reactionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 8,
    },
    countText: {
        color: colors.textLight,
    },
    actionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-around',
        paddingVertical: 10,
        borderTopWidth: 1,
        borderBottomWidth: 1,
        borderColor: colors.border,
        marginBottom: 12,
    },
    actionButton: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    actionButtonText: {
        fontSize: 15,
        color: colors.text,
        marginLeft: 6,
    },
    reviewItem: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderColor: colors.surface,
    },
    avatarSmall: {
        width: 36,
        height: 36,
        borderRadius: 18,
        backgroundColor: colors.border,
    },
    reviewBody: {
        marginLeft: 10,
        flex: 1,
    },
    reviewText: {
        color: colors.text,
        lineHeight: 18,
    },
    reviewMeta: {
        fontSize: 12,
        color: colors.textLight,
        marginTop: 6,
    },
    reviewInputContainer: {
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderTopWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.background,
    },
    ratingContainer: {
        flexDirection: 'row',
        marginBottom: 10,
    },
    reviewInput: {
        paddingVertical: 8,
        paddingHorizontal: 12,
        backgroundColor: colors.surface,
        borderRadius: 8,
        marginBottom: 8,
        minHeight: 60,
        textAlignVertical: 'top',
        color: colors.text,
    },
    viewIndicator: {
        color: colors.textLight,
        marginLeft: 8,
        fontSize: 18,
        lineHeight: 18,
    },
    editModalContainer: {
        flex: 1,
        backgroundColor: colors.surface,
    },
    editModalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    editModalTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    editModalCancel: {
        fontSize: 14,
        color: colors.textLight,
        fontWeight: '500',
    },
    editModalSave: {
        fontSize: 14,
        color: colors.primary,
        fontWeight: '600',
    },
    editModalContent: {
        flex: 1,
        padding: 16,
    },
    editField: {
        marginBottom: 20,
    },
    editLabel: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 8,
    },
    editInput: {
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 8,
        paddingHorizontal: 12,
        paddingVertical: 10,
        color: colors.text,
        fontSize: 14,
        backgroundColor: colors.background,
    },
    genreRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
    },
    genreChip: {
        paddingHorizontal: 12,
        paddingVertical: 8,
        backgroundColor: colors.background,
        borderRadius: 16,
        marginRight: 8,
        marginBottom: 8,
        borderWidth: 1,
        borderColor: colors.border,
    },
    genreChipActive: {
        backgroundColor: colors.primary,
        borderColor: colors.primary,
    },
    genreChipText: {
        fontSize: 13,
        color: colors.text,
        fontWeight: '500',
    },
    genreChipTextActive: {
        color: '#fff',
    },
    optionsMenu: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: colors.surface,
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        shadowColor: '#000',
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 12,
        zIndex: 9999,
    },
    optionItem: {
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderColor: colors.border,
        paddingHorizontal: 6,
    },
    optionText: {
        color: colors.text,
        fontSize: 14,
    },
    sheetOverlay: {
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        backgroundColor: 'rgba(0,0,0,0.35)',
        zIndex: 9998,
    },
    offlineBadge: { marginLeft: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: colors.surface },
    cancelButton: { padding: 6, marginLeft: 8 },
    cancelDownloadButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.error, justifyContent: 'center', alignItems: 'center', marginLeft: 12 },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.5)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    editReviewModal: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 20,
        width: '85%',
        maxHeight: '80%',
    },
    editModalTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    editModalButton: {
        paddingVertical: 12,
        borderRadius: 8,
        justifyContent: 'center',
        alignItems: 'center',
    },
});

export default BookDetailScreen;
