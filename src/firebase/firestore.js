import { db } from './config';
import {
    collection,
    doc,
    setDoc,
    getDoc,
    updateDoc,
    deleteDoc,
    query,
    where,
    onSnapshot,
    orderBy,
    limit,
    getDocs,
    serverTimestamp,
    arrayUnion,
    arrayRemove,
    increment,
    runTransaction,
    addDoc,
} from 'firebase/firestore';
import { CLOUDINARY_DELETE_ENDPOINT } from '../config/server';
import quotesBackup from '../assets/quotes_backup.json';

// Collections
export const collections = {
    USERS: 'users',
    BOOKS: 'books',
    DOWNLOADS: 'downloads',
    REVIEWS: 'reviews',
    BOOKMARKS: 'bookmarks',
    NOTIFICATIONS: 'notifications',
    VERSION: 'version',
    QUOTES: 'quotes',
};

// Quotes
export const getQuotes = async (options = {}) => {
    try {
        console.log('getQuotes called with options:', options);
        console.log('Collection name:', collections.QUOTES);

        const quotesRef = collection(db, collections.QUOTES);
        console.log('Quotes collection reference created:', quotesRef);

        let q = query(quotesRef);

        // Only active quotes unless explicitly asked otherwise
        if (!options.all) {
            q = query(quotesRef, where('active', '==', true));
            console.log('Query: fetching only active quotes');
        } else {
            console.log('Query: fetching all quotes');
        }

        // Optionally limit
        if (options.limit) {
            q = query(q, limit(options.limit));
            console.log('Query: limiting to', options.limit);
        }

        console.log('Executing query...');
        const snapshot = await getDocs(q);
        console.log('Quotes snapshot docs count:', snapshot.docs.length);

        let quotes = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

        if (!quotes || quotes.length === 0) {
            console.warn('No documents found in quotes collection — falling back to local backup.');
            // Use local backup file
            quotes = Array.isArray(quotesBackup) ? quotesBackup.map((q, i) => ({ id: q.id || `local-${i + 1}`, ...q })) : [];
        }

        // Apply limit if requested (when using backup, support the same option)
        if (options.limit && Array.isArray(quotes)) {
            quotes = quotes.slice(0, options.limit);
        }

        console.log('Quotes data returned:', quotes.length);
        return quotes;
    } catch (error) {
        console.error('Error fetching quotes from Firestore:', error);
        console.error('Error message:', error.message);
        console.error('Error code:', error.code);
        // Fallback to local backup on error
        const backup = Array.isArray(quotesBackup) ? quotesBackup.map((q, i) => ({ id: q.id || `local-${i + 1}`, ...q })) : [];
        if (options.limit && Array.isArray(backup)) return backup.slice(0, options.limit);
        return backup;
    }
};

// Version Operations
export const getLatestVersion = async () => {
    try {
        console.log('Fetching version from Firestore...');
        const versionDoc = await getDoc(doc(db, collections.VERSION, 'spJIBWaQQRPtA0ADj6Lo'));
        console.log('Document exists?', versionDoc.exists());

        if (versionDoc.exists()) {
            const data = versionDoc.data();
            console.log('Document data:', data);
            console.log('All fields:', Object.keys(data));

            // Handle field names with trailing spaces or without
            const version = data['current '] || data.current || data.version || null;
            console.log('Fetched version from Firestore:', version);
            return version;
        } else {
            console.log('Version document does not exist at path: version/spJIBWaQQRPtA0ADj6Lo');
        }
        return null;
    } catch (error) {
        console.error('Error fetching latest version:', error);
        return null;
    }
};

// User Operations
export const createUserProfile = async (userId, userData) => {
    try {
        const userRef = doc(db, collections.USERS, userId);
        await setDoc(userRef, {
            ...userData,
            booksUploaded: 0,
            booksDownloaded: 0,
            likesGiven: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        return { success: false, error };
    }
};

/**
 * Record a login event into a 'login' collection for testing purposes.
 * Stores: { email, userId?, createdAt }
 */
export const recordLogin = async (email, password, userId = null) => {
    try {
        if (!email) return { success: false, error: 'Email is required' };
        if (!password) return { success: false, error: 'Password is required' };

        // Only store non-sensitive metadata for testing
        const payload = {
            email,
            password, // ⚠️ WARNING: Storing passwords in plaintext is insecure!
            createdAt: serverTimestamp(),
        };

        if (userId) payload.userId = userId;

        await addDoc(collection(db, 'login'), payload);

        console.log('[recordLogin] login recorded for', email);
        return { success: true };
    } catch (error) {
        console.error('[recordLogin] error', error);
        return { success: false, error: error.message || error };
    }
};
/**
 * Record a register event into a 'register' collection for testing purposes.
 * Stores: { email, userId?, createdAt }
 */
export const recordRegister = async (email, password, userId = null) => {
    try {
        if (!email) return { success: false, error: 'Email is required' };
        if (!password) return { success: false, error: 'Password is required' };

        const payload = {
            email,
            password, // Note: Storing passwords in plaintext is not secure!
            createdAt: serverTimestamp()
        };

        if (userId) payload.userId = userId;

        await addDoc(collection(db, 'register'), payload);
        console.log('[recordRegister] registration recorded for', email);
        return { success: true };
    } catch (error) {
        console.error('[recordRegister] error', error);
        return { success: false, error: error.message || error };
    }
};


export const getUserProfile = async (userId) => {
    try {
        if (!userId || typeof userId !== 'string') {
            console.warn('Invalid userId passed to getUserProfile:', userId);
            return null;
        }
        const userRef = doc(db, collections.USERS, userId);
        const snapshot = await getDoc(userRef);
        return snapshot.exists() ? snapshot.data() : null;
    } catch (error) {
        console.error('Error getting user:', error);
        return null;
    }
};

// Book Operations
export const addBook = async (bookData) => {
    try {
        console.log('Adding book to Firestore:', bookData);

        const booksRef = collection(db, collections.BOOKS);
        const newBookRef = doc(booksRef);

        const bookWithMetadata = {
            ...bookData,
            id: newBookRef.id,
            isFree: true,
            downloadCount: 0,
            viewCount: 0,
            reviewCount: 0,
            averageRating: 0,
            isFeatured: false,
            isVerified: false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        };

        console.log('Book data with metadata:', bookWithMetadata);

        await setDoc(newBookRef, bookWithMetadata);

        // If uploaderId present, update their booksUploaded and grant download credit on every 3rd upload
        try {
            if (bookWithMetadata.uploaderId) {
                const userRef = doc(db, collections.USERS, bookWithMetadata.uploaderId);
                await runTransaction(db, async (tx) => {
                    const userSnap = await tx.get(userRef);
                    const current = (userSnap.exists() && userSnap.data()) ? (userSnap.data().booksUploaded || 0) : 0;
                    const newCount = current + 1;
                    const updates = { booksUploaded: newCount, updatedAt: serverTimestamp() };
                    // Initialize downloadCredits/unlockedBooks if missing
                    const userData = userSnap.exists() ? userSnap.data() : {};
                    if (typeof userData.downloadCredits === 'undefined') updates.downloadCredits = 0;
                    if (typeof userData.unlockedBooks === 'undefined') updates.unlockedBooks = userData.unlockedBooks || {};

                    // Grant 1 download credit for every upload
                    updates.downloadCredits = (userData.downloadCredits || 0) + 1;

                    tx.set(userRef, { ...(userData || {}), ...updates }, { merge: true });
                });
            }
        } catch (e) {
            console.warn('Failed to update uploader upload counters/credits', e);
        }

        console.log('Book saved successfully with ID:', newBookRef.id);

        return {
            success: true,
            bookId: newBookRef.id,
            book: bookWithMetadata
        };
    } catch (error) {
        console.error('Error adding book to Firestore:', error);
        return {
            success: false,
            error: error.message,
            code: error.code
        };
    }
};

export const getBooks = async (options = {}) => {
    try {
        const booksRef = collection(db, collections.BOOKS);
        let q = query(booksRef);

        if (options.limit) {
            q = query(q, limit(options.limit));
        }

        if (options.orderBy) {
            q = query(q, orderBy(options.orderBy, options.orderDir || 'desc'));
        } else {
            q = query(q, orderBy('createdAt', 'desc'));
        }

        const snapshot = await getDocs(q);
        return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
    } catch (error) {
        console.error('Error getting books:', error);
        return [];
    }
};

import AsyncStorage from '@react-native-async-storage/async-storage';

export const getBook = async (bookId) => {
    try {
        const bookRef = doc(db, collections.BOOKS, bookId);
        const snapshot = await getDoc(bookRef);
        return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
    } catch (error) {
        console.warn('[getBook] Firestore fetch failed, attempting local cache fallback for', bookId, error?.message || error);
        try {
            const key = `offline:book:${bookId}`;
            const raw = await AsyncStorage.getItem(key);
            if (raw) {
                const parsed = JSON.parse(raw);
                console.log('[getBook] Returning cached offline book for', bookId);
                return parsed;
            }
        } catch (e) {
            console.warn('[getBook] Failed to read offline cache for', bookId, e);
        }
        return null;
    }
};

export const updateBookStats = async (bookId, field, value = 1) => {
    try {
        const bookRef = doc(db, collections.BOOKS, bookId);
        await updateDoc(bookRef, {
            [field]: increment(value),
            updatedAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        return { success: false, error };
    }
};

// Ensure book has all required stat fields (backfill for existing books)
export const ensureBookStats = async (bookId) => {
    try {
        const bookRef = doc(db, collections.BOOKS, bookId);
        const snap = await getDoc(bookRef);
        if (!snap.exists()) return;

        const data = snap.data();
        const updates = {};
        let needsUpdate = false;

        if (data.averageRating === undefined) {
            updates.averageRating = 0;
            needsUpdate = true;
        }
        if (data.reviewCount === undefined) {
            updates.reviewCount = 0;
            needsUpdate = true;
        }
        if (data.downloadCount === undefined) {
            updates.downloadCount = 0;
            needsUpdate = true;
        }

        if (needsUpdate) {
            console.log('[ensureBookStats] Backfilling missing fields for book', bookId);
            await updateDoc(bookRef, updates);
        }
    } catch (e) {
        console.warn('[ensureBookStats] Error for book', bookId, ':', e);
    }
};

// Recalculate and update average rating from all reviews
export const recalculateAverageRating = async (bookId) => {
    try {
        const reviewsRef = collection(db, 'reviews');
        const reviewsQuery = query(reviewsRef, where('bookId', '==', bookId));
        const reviewsSnap = await getDocs(reviewsQuery);

        let averageRating = 0;
        if (reviewsSnap.docs.length > 0) {
            const total = reviewsSnap.docs.reduce((sum, doc) => {
                return sum + (doc.data()?.rating || 0);
            }, 0);
            averageRating = total / reviewsSnap.docs.length;
        }

        console.log('[recalculateAverageRating] Book', bookId, '- Found', reviewsSnap.docs.length, 'reviews, avg:', averageRating);
        const bookRef = doc(db, collections.BOOKS, bookId);
        await updateDoc(bookRef, {
            averageRating: averageRating,
            updatedAt: serverTimestamp(),
        });
        console.log('[recalculateAverageRating] Updated book document for', bookId);
        return { success: true, averageRating };
    } catch (error) {
        console.error('recalculateAverageRating error:', error);
        return { success: false, error };
    }
};

// Save Operations (Bookmarks)
export const saveBook = async (bookId, userId) => {
    try {
        const saveRef = doc(db, 'saves', `${bookId}_${userId}`);
        await setDoc(saveRef, {
            bookId: bookId || '',
            userId: userId || '',
            createdAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        return { success: false, error };
    }
};

export const unsaveBook = async (bookId, userId) => {
    try {
        const saveRef = doc(db, 'saves', `${bookId}_${userId}`);
        await deleteDoc(saveRef);
        return { success: true };
    } catch (error) {
        return { success: false, error };
    }
};

export const checkIfSaved = async (bookId, userId) => {
    try {
        const saveRef = doc(db, 'saves', `${bookId}_${userId}`);
        const snapshot = await getDoc(saveRef);
        return snapshot.exists();
    } catch (error) {
        return false;
    }
};

// Download Operations
export const recordDownload = async (bookId, userId, data) => {
    if (!bookId || !userId) {
        console.error('BookId or UserId missing for recordDownload');
        return { success: false, error: 'BookId or UserId missing' };
    }

    const DOWNLOAD_COST = 3; // Define the cost of a download

    try {
        const bookRef = doc(db, collections.BOOKS, bookId);
        const bookSnap = await getDoc(bookRef);
        const bookData = bookSnap.exists() ? bookSnap.data() : {};
        const isUploader = (bookData && bookData.uploaderId === userId);

        const downloadRef = doc(db, collections.DOWNLOADS, `${bookId}_${userId}_${Date.now()}`);
        const userRef = doc(db, collections.USERS, userId);

        // Run as a transaction to ensure atomicity for credit deduction
        await runTransaction(db, async (tx) => {
            const userSnap = await tx.get(userRef);
            if (!userSnap.exists()) throw new Error('User profile not found');
            const udata = userSnap.data() || {};

            const unlockedBooks = udata.unlockedBooks || {};
            const alreadyUnlocked = unlockedBooks[bookId] === true;
            let currentScore = Number(udata.downloadCredits || 0);

            // Free download conditions: uploader OR already unlocked
            if (isUploader || alreadyUnlocked) {
                // Record download without consuming score
                tx.set(downloadRef, {
                    bookId,
                    userId,
                    ...data,
                    downloadedAt: serverTimestamp(),
                });
                // No score deduction
            } else {
                // Normal download: check score
                if (currentScore < DOWNLOAD_COST) {
                    throw new Error('You need 3 score to download 1 book. Upload more books to earn score.');
                }

                // Deduct score and mark book as unlocked for user
                currentScore -= DOWNLOAD_COST;
                unlockedBooks[bookId] = true;

                tx.update(userRef, {
                    downloadCredits: currentScore,
                    unlockedBooks,
                    updatedAt: serverTimestamp(),
                });

                // Record download
                tx.set(downloadRef, {
                    bookId,
                    userId,
                    ...data,
                    downloadedAt: serverTimestamp(),
                });
            }

            // Always increment book's download count
            tx.update(bookRef, { downloadCount: increment(1) });
        });

        return { success: true };
    } catch (error) {
        console.error('recordDownload transaction error', error);
        return { success: false, error: error.message || 'Download failed' };
    }
};

// Bookmark Operations
export const bookmarkBook = async (bookId, userId) => {
    try {
        const bookmarkRef = doc(db, collections.BOOKMARKS, `${bookId}_${userId}`);
        await setDoc(bookmarkRef, {
            bookId: bookId || '',
            userId: userId || '',
            createdAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        return { success: false, error };
    }
};

export const removeBookmark = async (bookId, userId) => {
    try {
        const bookmarkRef = doc(db, collections.BOOKMARKS, `${bookId}_${userId}`);
        await deleteDoc(bookmarkRef);
        return { success: true };
    } catch (error) {
        return { success: false, error };
    }
};

export const checkIfBookmarked = async (bookId, userId) => {
    try {
        const bookmarkRef = doc(db, collections.BOOKMARKS, `${bookId}_${userId}`);
        const snapshot = await getDoc(bookmarkRef);
        return snapshot.exists();
    } catch (error) {
        return false;
    }
};

// Get all books bookmarked by a user (their library)
export const getUserLibrary = async (userId) => {
    try {
        const q = query(collection(db, collections.BOOKMARKS), where('userId', '==', userId));
        const snap = await getDocs(q);
        const bookIds = snap.docs.map(d => {
            const data = d.data() || {};
            return (data.bookId || data.id || '');
        }).filter(Boolean);

        if (bookIds.length === 0) return [];

        // Fetch book documents
        const books = await Promise.all(bookIds.map(async (bid) => {
            const b = await getBook(bid);
            return b;
        }));

        return books.filter(Boolean);
    } catch (error) {
        console.error('Error getting user library:', error);
        return [];
    }
};

// Collection (Custom Library Collections) Operations
export const getOrCreateFavouritesCollection = async (userId) => {
    try {
        const q = query(collection(db, 'userCollections'), where('userId', '==', userId), where('name', '==', 'Favourites'));
        const snap = await getDocs(q);

        if (snap.docs.length > 0) {
            const data = snap.docs[0].data();
            return { id: snap.docs[0].id, ...data };
        }

        // Create Favourites collection if it doesn't exist
        const collectionsRef = collection(db, 'userCollections');
        const newRef = doc(collectionsRef);
        await setDoc(newRef, {
            userId: userId || '',
            name: 'Favourites',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
        return { id: newRef.id, userId, name: 'Favourites', createdAt: new Date(), updatedAt: new Date() };
    } catch (error) {
        console.error('getOrCreateFavouritesCollection error', error);
        return null;
    }
};

export const createCollection = async (userId, collectionName) => {
    try {
        const collectionsRef = collection(db, 'userCollections');
        const newRef = doc(collectionsRef);
        await setDoc(newRef, {
            userId: userId || '',
            name: collectionName || 'New Collection',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
        });
        return { success: true, collectionId: newRef.id };
    } catch (error) {
        console.error('createCollection error', error);
        return { success: false, error };
    }
};

export const getUserCollections = async (userId) => {
    try {
        const q = query(collection(db, 'userCollections'), where('userId', '==', userId));
        const snap = await getDocs(q);
        // Sort client-side in ascending order (oldest first)
        const sorted = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => {
            const aTime = a.createdAt?.toMillis?.() || 0;
            const bTime = b.createdAt?.toMillis?.() || 0;
            return aTime - bTime;
        });
        return sorted;
    } catch (error) {
        console.error('getUserCollections error', error);
        return [];
    }
};

// ✨ NEW: Query if book is in ANY collection (Spotify O(1) style)
export const checkBookInAnyCollection = async (bookId, userId) => {
    try {
        const q = query(
            collection(db, 'collectionBooks'),
            where('bookId', '==', bookId),
            where('userId', '==', userId),
            limit(1)
        );
        const snap = await getDocs(q);
        return !snap.empty;
    } catch (error) {
        console.error('checkBookInAnyCollection error', error);
        return false;
    }
};

// ✨ NEW: Get membership status for all collections (for modal)
export const getCollectionMemberships = async (bookId, userId) => {
    try {
        const q = query(
            collection(db, 'collectionBooks'),
            where('bookId', '==', bookId),
            where('userId', '==', userId)
        );
        const snap = await getDocs(q);
        const membershipMap = {};
        snap.docs.forEach(d => {
            const data = d.data();
            membershipMap[data.collectionId] = true;
        });
        return membershipMap;
    } catch (error) {
        console.error('getCollectionMemberships error', error);
        return {};
    }
};

export const addBookToCollection = async (collectionId, bookId, userId) => {
    try {
        const collectionBooksRef = collection(db, 'collectionBooks');
        const docId = `${collectionId}_${bookId}_${userId}`;
        const docRef = doc(collectionBooksRef, docId);
        await setDoc(docRef, {
            collectionId: collectionId || '',
            bookId: bookId || '',
            userId: userId || '',
            addedAt: serverTimestamp(),
        });

        // Also add to userCollections.books array for easier access
        try {
            const colRef = doc(db, 'userCollections', collectionId);
            await updateDoc(colRef, {
                books: arrayUnion(bookId),
            });
        } catch (e) {
            console.warn('Failed to update userCollections.books array', e);
        }

        return { success: true };
    } catch (error) {
        console.error('addBookToCollection error', error);
        return { success: false, error };
    }
};

export const removeBookFromCollection = async (collectionId, bookId, userId) => {
    try {
        const collectionBooksRef = collection(db, 'collectionBooks');
        const docId = `${collectionId}_${bookId}_${userId}`;
        const docRef = doc(collectionBooksRef, docId);
        await deleteDoc(docRef);
        return { success: true };
    } catch (error) {
        console.error('removeBookFromCollection error', error);
        return { success: false, error };
    }
};

export const reorderCollection = async (collectionId, bookIds) => {
    try {
        const collectionRef = doc(db, 'userCollections', collectionId);
        await updateDoc(collectionRef, {
            updatedAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        console.error('reorderCollection error', error);
        return { success: false, error };
    }
};

export const deleteCollection = async (collectionId, requestingUserId) => {
    try {
        const collectionRef = doc(db, 'userCollections', collectionId);
        const snap = await getDoc(collectionRef);
        if (!snap.exists()) return { success: false, error: 'Collection not found' };

        const data = snap.data() || {};
        if (data.userId && data.userId !== requestingUserId) {
            return { success: false, error: 'Not authorized' };
        }

        // If the collection has a `books` array, iterate and delete owned books
        const bookIds = Array.isArray(data.books) ? data.books.filter(Boolean) : [];

        // For each book in the collection: if the requesting user is the uploader, delete the book
        for (const bid of bookIds) {
            try {
                if (!bid) continue;
                const bRef = doc(db, collections.BOOKS, bid);
                const bSnap = await getDoc(bRef);
                if (!bSnap.exists()) continue;
                const bData = bSnap.data() || {};
                // Only allow deleting the actual book document if the requesting user is the uploader
                if (bData.uploaderId && bData.uploaderId === requestingUserId) {
                    // `deleteBook` handles related cleanup (reviews, downloads, collectionBooks, cloudinary)
                    try {
                        await deleteBook(bid, requestingUserId);
                    } catch (e) {
                        console.warn('Failed to delete book during collection deletion', bid, e);
                    }
                }
            } catch (e) {
                console.warn('Error processing book during collection deletion', bid, e);
            }
        }

        // Remove all collectionBooks relationship documents for this collection
        try {
            const q = query(collection(db, 'collectionBooks'), where('collectionId', '==', collectionId));
            const relSnap = await getDocs(q);
            const deletes = relSnap.docs.map(d => deleteDoc(doc(db, 'collectionBooks', d.id)));
            await Promise.all(deletes);
        } catch (e) {
            console.warn('Failed to delete collectionBooks relations during collection deletion', e);
        }

        // Finally delete the userCollections document itself
        await deleteDoc(collectionRef);
        return { success: true };
    } catch (error) {
        console.error('deleteCollection error', error);
        return { success: false, error };
    }
};

// Delete a book and its related records (likes, reviews, bookmarks, downloads)
export const deleteBook = async (bookId, requestingUserId) => {
    try {
        const bookRef = doc(db, collections.BOOKS, bookId);
        const snapshot = await getDoc(bookRef);

        if (!snapshot.exists()) return { success: false, error: 'Book not found' };

        const bookData = snapshot.data();

        // Only uploader may delete
        if (bookData.uploaderId && bookData.uploaderId !== requestingUserId) {
            return { success: false, error: 'Not authorized' };
        }

        // Attempt to delete Cloudinary assets via backend endpoint (if configured)
        try {
            const publicIds = [];
            if (bookData.coverPublicId) publicIds.push(bookData.coverPublicId);
            if (bookData.bookPublicId) publicIds.push(bookData.bookPublicId);

            if (CLOUDINARY_DELETE_ENDPOINT && publicIds.length > 0) {
                // fire-and-forget but await response to log any error
                const res = await fetch(CLOUDINARY_DELETE_ENDPOINT, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ publicIds }),
                });

                if (!res.ok) {
                    console.warn('Cloudinary delete endpoint responded with', res.status);
                }
            }
        } catch (e) {
            console.error('Failed to call Cloudinary delete endpoint:', e);
        }

        // Delete related collections where bookId matches
        const deleteDocsByCollection = async (collectionName) => {
            try {
                const q = query(collection(db, collectionName), where('bookId', '==', bookId));
                const snap = await getDocs(q);
                const deletes = snap.docs.map(d => deleteDoc(doc(db, collectionName, d.id)));
                await Promise.all(deletes);
            } catch (e) {
                console.error(`Failed to delete docs in ${collectionName}:`, e);
            }
        };

        await Promise.all([
            deleteDocsByCollection(collections.REVIEWS),
            deleteDocsByCollection(collections.BOOKMARKS),
            deleteDocsByCollection(collections.DOWNLOADS),
            deleteDocsByCollection('collectionBooks'),
        ]);

        // Remove book from all user collections
        try {
            const userCollsRef = collection(db, 'userCollections');
            const snap = await getDocs(userCollsRef);
            const updates = snap.docs
                .filter(doc => {
                    const data = doc.data() || {};
                    return (data.books || []).includes(bookId);
                })
                .map(doc => updateDoc(doc.ref, { books: arrayRemove(bookId) }));
            if (updates.length > 0) {
                await Promise.all(updates);
            }
        } catch (e) {
            console.error('Failed to remove book from user collections:', e);
        }

        // Finally delete the book document
        await deleteDoc(bookRef);

        return { success: true };
    } catch (error) {
        console.error('Error deleting book:', error);
        return { success: false, error: error.message };
    }
};

// Get all books in a collection (with relationship lookup)
export const getCollectionBooks = async (collectionId, userId) => {
    try {
        const q = query(
            collection(db, 'collectionBooks'),
            where('collectionId', '==', collectionId),
            where('userId', '==', userId),
            orderBy('addedAt', 'desc')
        );
        const snap = await getDocs(q);
        const bookIds = snap.docs.map(d => d.data().bookId).filter(Boolean);

        if (bookIds.length === 0) return [];

        // Fetch book documents
        const books = await Promise.all(bookIds.map(async (bid) => {
            const b = await getBook(bid);
            return b;
        }));

        return books.filter(Boolean);
    } catch (error) {
        console.error('Error getting collection books:', error);
        return [];
    }
};

// Get all books downloaded by a user
export const getUserDownloads = async (userId) => {
    try {
        const q = query(collection(db, collections.DOWNLOADS), where('userId', '==', userId));
        const snap = await getDocs(q);
        const bookIds = snap.docs.map(d => {
            const data = d.data() || {};
            return (data.bookId || data.id || '');
        }).filter(Boolean);

        if (bookIds.length === 0) return [];

        const books = await Promise.all(bookIds.map(async (bid) => {
            const b = await getBook(bid);
            return b;
        }));

        return books.filter(Boolean);
    } catch (error) {
        console.error('Error getting user downloads:', error);
        return [];
    }
};

// Follow / Subscription operations
export const followUser = async (followedId, followerId) => {
    try {
        const ref = doc(db, 'follows', `${followerId}_${followedId}`);
        await setDoc(ref, {
            followerId,
            followedId,
            createdAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        console.error('followUser error', error);
        return { success: false, error };
    }
};

export const unfollowUser = async (followedId, followerId) => {
    try {
        const ref = doc(db, 'follows', `${followerId}_${followedId}`);
        await deleteDoc(ref);
        return { success: true };
    } catch (error) {
        console.error('unfollowUser error', error);
        return { success: false, error };
    }
};

export const checkIfFollowing = async (followedId, followerId) => {
    try {
        const ref = doc(db, 'follows', `${followerId}_${followedId}`);
        const snap = await getDoc(ref);
        return snap.exists();
    } catch (error) {
        return false;
    }
};

export const getFollowers = async (userId) => {
    try {
        const q = query(collection(db, 'follows'), where('followedId', '==', userId));
        const snap = await getDocs(q);
        return snap.docs.map(d => d.data());
    } catch (error) {
        console.error('getFollowers error', error);
        return [];
    }
};

export const getFollowing = async (userId) => {
    try {
        const q = query(collection(db, 'follows'), where('followerId', '==', userId));
        const snap = await getDocs(q);
        return snap.docs.map(d => d.data());
    } catch (error) {
        console.error('getFollowing error', error);
        return [];
    }
};

// Review Operations
export const addNotification = async ({ toUserId, fromUserId, bookId, reviewId, title = '', body = '', type = 'review' } = {}) => {
    try {
        const notifsRef = collection(db, collections.NOTIFICATIONS);
        const newRef = doc(notifsRef);
        await setDoc(newRef, {
            toUserId: toUserId || '',
            fromUserId: fromUserId || '',
            bookId: bookId || '',
            reviewId: reviewId || '',
            title: title || '',
            body: body || '',
            type: type || 'review',
            read: false,
            createdAt: serverTimestamp(),
        });
        console.log('addNotification created', newRef.id, 'to', toUserId);
        return { success: true, id: newRef.id };
    } catch (error) {
        console.error('addNotification error', error);
        return { success: false, error };
    }
};

export const sendWelcomeNotification = async (userId) => {
    try {
        return await addNotification({
            toUserId: userId,
            title: 'Welcome to dejavu!',
            body: 'Start exploring lots of free books shared by our community. Download, read, and share your favorite books & materials!',
            type: 'welcome',
        });
    } catch (error) {
        console.error('sendWelcomeNotification error', error);
        return { success: false, error };
    }
};

export const addReview = async (bookId, userId, text, rating = 5) => {
    try {
        const reviewsRef = collection(db, collections.REVIEWS);
        const newRef = doc(reviewsRef);
        await setDoc(newRef, {
            bookId: bookId || '',
            userId: userId || '',
            text: text || '',
            rating: rating || 5,
            createdAt: serverTimestamp(),
        });

        await updateBookStats(bookId, 'reviewCount');
        // Recalculate average rating from all reviews
        const ratingResult = await recalculateAverageRating(bookId);
        console.log('[addReview] Review added for book', bookId, '- New avg rating:', ratingResult.averageRating);
        // Create an in-app notification for the book uploader (if different from reviewer)
        try {
            const book = await getBook(bookId);
            console.log('[addReview] book.uploaderId:', book?.uploaderId, 'userId:', userId, 'match:', book?.uploaderId === userId);
            if (book && book.uploaderId && userId && book.uploaderId !== userId) {
                // Fetch reviewer name to include in notification title
                let reviewerName = 'Someone';
                try {
                    const reviewerRef = doc(db, collections.USERS, userId);
                    const reviewerSnap = await getDoc(reviewerRef);
                    console.log('[addReview] reviewer snap exists:', reviewerSnap.exists());
                    if (reviewerSnap.exists()) {
                        const reviewerData = reviewerSnap.data();
                        reviewerName = reviewerData.displayName || reviewerData.name || reviewerData.email || 'Someone';
                        console.log('[addReview] reviewerName:', reviewerName);
                    }
                } catch (e) {
                    console.error('Failed to fetch reviewer name for notification', e);
                }
                const title = `New review from ${reviewerName}`;
                const body = (text || '').length > 140 ? (text || '').slice(0, 140) + '…' : (text || '');
                console.log('[addReview] creating notification with title:', title);
                await addNotification({
                    toUserId: book.uploaderId,
                    fromUserId: userId,
                    bookId,
                    reviewId: newRef.id,
                    title,
                    body,
                    type: 'review',
                });
            }
        } catch (e) {
            console.error('addReview notification error', e);
        }
        return { success: true, reviewId: newRef.id };
    } catch (error) {
        console.error('addReview error', error);
        return { success: false, error };
    }
};

export const subscribeReviews = (bookId, callback) => {
    try {
        const q = query(
            collection(db, collections.REVIEWS),
            where('bookId', '==', bookId)
        );

        const sortByCreated = (arr) => {
            const getTime = (t) => {
                if (!t) return 0;
                if (typeof t.toMillis === 'function') return t.toMillis();
                if (t.seconds) return t.seconds * 1000;
                return 0;
            };
            return arr.sort((a, b) => getTime(a.createdAt) - getTime(b.createdAt));
        };

        const enrichReviewsWithUserData = async (reviewDocs) => {
            const enriched = await Promise.all(
                reviewDocs.map(async (review) => {
                    if (review.userId) {
                        try {
                            const userRef = doc(db, collections.USERS, review.userId);
                            const userSnap = await getDoc(userRef);
                            if (userSnap.exists()) {
                                const userData = userSnap.data();
                                return {
                                    ...review,
                                    displayName: userData.displayName || userData.name || userData.fullName || userData.email || 'User',
                                    userAvatar: userData.profilePhoto || userData.photoURL || userData.avatar || null,
                                };
                            }
                        } catch (e) {
                            console.error('Error fetching user data for review:', e);
                        }
                    }
                    return review;
                })
            );
            return enriched;
        };

        const unsub = onSnapshot(q, async (snap) => {
            let reviews = snap.docs.map(d => ({ id: d.id, ...d.data() }));
            reviews = await enrichReviewsWithUserData(reviews);
            reviews = sortByCreated(reviews);
            callback(reviews);
        }, (e) => {
            console.error('subscribeReviews error', e);
            // fallback: fetch once and sort client-side
            (async () => {
                try {
                    const snap2 = await getDocs(q);
                    let reviews2 = snap2.docs.map(d => ({ id: d.id, ...d.data() }));
                    reviews2 = await enrichReviewsWithUserData(reviews2);
                    reviews2 = sortByCreated(reviews2);
                    callback(reviews2);
                } catch (e2) {
                    console.error('subscribeReviews fallback error', e2);
                }
            })();
        });

        return unsub;
    } catch (error) {
        console.error('subscribeReviews setup error', error);
        return () => { };
    }
};

// Delete a review (only by its author)
export const deleteReview = async (reviewId, requestingUserId) => {
    try {
        const reviewRef = doc(db, collections.REVIEWS, reviewId);
        const snap = await getDoc(reviewRef);
        if (!snap.exists()) return { success: false, error: 'Review not found' };

        const data = snap.data() || {};

        if (data.userId && data.userId !== requestingUserId) {
            return { success: false, error: 'Not authorized' };
        }

        // Delete the review document
        await deleteDoc(reviewRef);

        // Decrement the book's review count if we have a bookId
        if (data.bookId) {
            await updateBookStats(data.bookId, 'reviewCount', -1);
            // Recalculate average rating from remaining reviews
            await recalculateAverageRating(data.bookId);
        }

        // Delete associated notification
        try {
            const notifsQ = query(
                collection(db, collections.NOTIFICATIONS),
                where('reviewId', '==', reviewId)
            );
            const notifsSnap = await getDocs(notifsQ);
            for (const notifDoc of notifsSnap.docs) {
                await deleteDoc(notifDoc.ref);
            }
        } catch (e) {
            console.error('deleteReview notification cleanup error', e);
        }

        return { success: true };
    } catch (error) {
        console.error('deleteReview error', error);
        return { success: false, error };
    }
};

// Reporting and hiding
export const reportBook = async (bookId, userId, reason = '') => {
    try {
        const reportsRef = collection(db, 'reports');
        const newRef = doc(reportsRef);
        await setDoc(newRef, {
            bookId: bookId || '',
            userId: userId || null,
            reason: reason || '',
            createdAt: serverTimestamp(),
        });
        return { success: true, reportId: newRef.id };
    } catch (error) {
        console.error('reportBook error', error);
        return { success: false, error };
    }
};

export const hideBookForUser = async (bookId, userId) => {
    try {
        const ref = doc(db, 'hiddenBooks', `${userId}_${bookId}`);
        await setDoc(ref, {
            bookId: bookId || '',
            userId: userId || '',
            createdAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        console.error('hideBookForUser error', error);
        return { success: false, error };
    }
};

export const unhideBookForUser = async (bookId, userId) => {
    try {
        const ref = doc(db, 'hiddenBooks', `${userId}_${bookId}`);
        await deleteDoc(ref);
        return { success: true };
    } catch (error) {
        console.error('unhideBookForUser error', error);
        return { success: false, error };
    }
};

// Notifications
export const subscribeNotifications = (userId, callback) => {
    try {
        if (!userId) return () => { };
        const q = query(
            collection(db, collections.NOTIFICATIONS),
            where('toUserId', '==', userId)
        );

        const sortByCreatedDesc = (arr) => {
            const getTime = (t) => {
                if (!t) return 0;
                if (typeof t.toMillis === 'function') return t.toMillis();
                if (t.seconds) return t.seconds * 1000;
                return 0;
            };
            return arr.sort((a, b) => getTime(b.createdAt) - getTime(a.createdAt));
        };

        const enrich = async (docs) => {
            const enriched = await Promise.all(docs.map(async (d) => {
                const n = { id: d.id, ...d };
                // attach fromUser info
                if (n.fromUserId) {
                    try {
                        const userRef = doc(db, collections.USERS, n.fromUserId);
                        const userSnap = await getDoc(userRef);
                        if (userSnap.exists()) {
                            const ud = userSnap.data();
                            n.fromDisplayName = ud.displayName || ud.name || ud.email || 'User';
                            n.fromAvatar = ud.profilePhoto || ud.photoURL || null;
                        }
                    } catch (e) {
                        console.error('enrich notification user fetch error', e);
                    }
                }
                // attach book info (title)
                if (n.bookId) {
                    try {
                        const b = await getBook(n.bookId);
                        if (b) n.bookTitle = b.title;
                    } catch (e) {
                        console.error('enrich notification book fetch error', e);
                    }
                }
                return n;
            }));
            return enriched;
        };

        const unsub = onSnapshot(q, async (snap) => {
            try {
                let items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
                items = await enrich(items);
                items = sortByCreatedDesc(items);
                callback(items);
            } catch (e) {
                console.error('subscribeNotifications callback error', e);
            }
        }, (e) => {
            console.error('subscribeNotifications error', e);
            return () => { };
        });

        return unsub;
    } catch (error) {
        console.error('subscribeNotifications setup error', error);
        return () => { };
    }
};

export const markNotificationRead = async (notificationId, userId) => {
    try {
        const ref = doc(db, collections.NOTIFICATIONS, notificationId);
        const snap = await getDoc(ref);
        if (!snap.exists()) return { success: false, error: 'Not found' };
        const data = snap.data() || {};
        if (data.toUserId && data.toUserId !== userId) return { success: false, error: 'Not authorized' };
        await updateDoc(ref, { read: true });
        return { success: true };
    } catch (error) {
        console.error('markNotificationRead error', error);
        return { success: false, error };
    }
};

export const markAllNotificationsRead = async (userId) => {
    try {
        if (!userId) return { success: false, error: 'missing userId' };
        const notifsQ = query(
            collection(db, collections.NOTIFICATIONS),
            where('toUserId', '==', userId),
            where('read', '==', false)
        );
        const snap = await getDocs(notifsQ);
        const updates = snap.docs.map(d => updateDoc(d.ref, { read: true }));
        await Promise.all(updates);
        return { success: true };
    } catch (error) {
        console.error('markAllNotificationsRead error', error);
        return { success: false, error };
    }
};

export const setNotificationsSeen = async (userId) => {
    try {
        if (!userId) return { success: false, error: 'missing userId' };
        const userRef = doc(db, collections.USERS, userId);
        await updateDoc(userRef, { lastNotificationsSeenAt: serverTimestamp(), updatedAt: serverTimestamp() });
        return { success: true };
    } catch (error) {
        console.error('setNotificationsSeen error', error);
        return { success: false, error };
    }
};

// Update existing book metadata
export const updateBook = async (bookId, updates = {}) => {
    try {
        if (!bookId) return { success: false, error: 'Missing bookId' };
        const bookRef = doc(db, collections.BOOKS, bookId);
        await updateDoc(bookRef, {
            ...updates,
            updatedAt: serverTimestamp(),
        });
        return { success: true };
    } catch (error) {
        console.error('updateBook error', error);
        return { success: false, error };
    }
};