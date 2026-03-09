import * as FileSystem from 'expo-file-system';
import { DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { db } from '../firebase/config';
import { collection, query, where, getDocs, deleteDoc, doc } from 'firebase/firestore';

/**
 * Remove local files and Firestore download docs for a given book and user.
 * Returns { deletedFiles: string[], deletedDocs: string[] }
 */
export const removeLocalDownloadsForUser = async (book, userId) => {
    const deletedFiles = [];
    const deletedDocs = [];
    if (!book || !book.id || !userId) return { deletedFiles, deletedDocs };

    try {
        const dq = query(collection(db, 'downloads'), where('bookId', '==', book.id), where('userId', '==', userId));
        const snap = await getDocs(dq);
        console.log('removeLocalDownloadsForUser: found download docs count=', snap.docs.length, 'for book=', book.id, 'user=', userId);
        for (const d of snap.docs) {
            const data = d.data() || {};
            const rawCandidates = [];
            if (data.localPath) rawCandidates.push(data.localPath);
            if (data.localUri) rawCandidates.push(data.localUri);
            if (data.fileName) rawCandidates.push(data.fileName);

            // also try deriving filename from book urls
            const fileUrl = book.bookUrl || book.fileUrl || (book.file && (book.file.url || book.file)) || '';
            if (fileUrl) {
                const name = fileUrl.split('/').pop().split('?')[0];
                if (name) rawCandidates.push(name);
            }

            // build a set of normalized candidate paths to try
            const candidates = new Set();
            const booksDir = `${FileSystem.documentDirectory}books`;

            for (const c of rawCandidates) {
                if (!c) continue;
                let s = String(c).trim();
                if (!s) continue;
                // strip file:// prefix for basename checks
                const withoutProto = s.replace(/^file:\/\//, '');
                candidates.add(s);
                candidates.add(withoutProto);
                // if candidate looks like a bare filename, add a path under books dir
                const base = (withoutProto.split('/').pop() || withoutProto).split('?')[0];
                if (base) {
                    candidates.add(`${booksDir}/${base}`);
                    candidates.add(`${booksDir}/${decodeURIComponent(base)}`);
                    candidates.add(`${booksDir}/${encodeURIComponent(base)}`);
                }
                // also add decoded/encoded variants
                try {
                    candidates.add(decodeURIComponent(s));
                } catch (e) { }
                try {
                    candidates.add(encodeURIComponent(s));
                } catch (e) { }
            }

            console.log('removeLocalDownloadsForUser: download doc', d.id, 'rawCandidates=', rawCandidates, 'expanded=', Array.from(candidates));

            // attempt direct deletes first
            for (const p of Array.from(candidates)) {
                if (!p) continue;
                try {
                    const info = await FileSystem.getInfoAsync(p);
                    console.log('removeLocalDownloadsForUser: file info for', p, info);
                    if (info.exists) {
                        await FileSystem.deleteAsync(p, { idempotent: true });
                        deletedFiles.push(p);
                        console.log('removeLocalDownloadsForUser: deleted file', p);
                    }
                } catch (e) {
                    // ignore per-file errors, continue trying other variants
                }
            }

            // If still not deleted, try matching by basename within the books directory (case-insensitive)
            try {
                const dirPath = `${FileSystem.documentDirectory}books`;
                const dirInfo = await FileSystem.getInfoAsync(dirPath);
                if (dirInfo.exists) {
                    const files = await FileSystem.readDirectoryAsync(dirPath);
                    for (const maybe of files) {
                        const lower = maybe.toLowerCase();
                        for (const cand of Array.from(candidates)) {
                            if (!cand) continue;
                            const candBase = String(cand).split('/').pop().toLowerCase();
                            if (!candBase) continue;
                            if (lower === candBase || lower.includes(candBase) || candBase.includes(lower)) {
                                const full = `${dirPath}/${maybe}`;
                                try {
                                    await FileSystem.deleteAsync(full, { idempotent: true });
                                    deletedFiles.push(full);
                                    console.log('removeLocalDownloadsForUser: deleted by basename match', full, 'for candidate', cand);
                                } catch (e) {
                                    // ignore
                                }
                            }
                        }
                    }
                }
            } catch (e) {
                // ignore directory-scan errors
            }

            // delete the download doc
            try {
                await deleteDoc(doc(db, 'downloads', d.id));
                deletedDocs.push(d.id);
                console.log('removeLocalDownloadsForUser: deleted download doc', d.id);
                try {
                    DeviceEventEmitter.emit('downloads:changed', { bookId: book.id, userId });
                } catch (e) { }
            } catch (e) {
                console.warn('removeLocalDownloadsForUser: failed to delete download doc', d.id, e);
            }
        }

        // re-check remaining download docs for this user/book
        try {
            const snap2 = await getDocs(query(collection(db, 'downloads'), where('bookId', '==', book.id), where('userId', '==', userId)));
            console.log('removeLocalDownloadsForUser: remaining download docs after deletion=', snap2.docs.map(x => x.id));
        } catch (e) {
            console.warn('removeLocalDownloadsForUser: failed to re-query downloads', e);
        }
    } catch (e) {
        // ignore top-level errors but return what we managed
        console.warn('removeLocalDownloadsForUser error', e);
    }

    return { deletedFiles, deletedDocs };
};

/**
 * Save local download metadata and cache for offline use
 * - updates offline:downloads:<userId> mapping
 * - stores offline:book:<bookId> metadata including title and coverLocalPath
 */
export const saveLocalDownload = async (book, userId, { fileName, localPath, title, coverUrl } = {}) => {
    if (!book || !book.id || !userId) return false;

    try {
        console.log(`[saveLocalDownload] Starting for book: ${book.id}, title: ${title || book.title}`);

        // Update downloads mapping cache
        const downloadsCacheKey = `offline:downloads:${userId}`;
        let mapping = {};
        try {
            const raw = await AsyncStorage.getItem(downloadsCacheKey);
            mapping = raw ? JSON.parse(raw) : {};
        } catch (e) {
            mapping = {};
        }

        const addKey = (k) => {
            if (!k) return;
            const kk = String(k).toLowerCase();
            if (kk) mapping[kk] = book.id;
        };

        addKey(fileName);
        addKey(localPath);
        if (localPath) {
            const base = localPath.split('/').pop();
            addKey(base);
        }
        // ensure basename from fileName too
        if (fileName) addKey((String(fileName).split('/').pop() || fileName));

        try {
            await AsyncStorage.setItem(downloadsCacheKey, JSON.stringify(mapping));
            console.log(`[saveLocalDownload] Downloads mapping persisted for user: ${userId}`);
        } catch (e) {
            console.warn('saveLocalDownload: failed to persist downloads cache', e);
        }

        // Attempt to download and cache cover image locally to PERSISTENT storage
        let coverLocalPath = null;
        if (coverUrl) {
            try {
                const extMatch = (coverUrl.split('?')[0].split('.').pop() || 'jpg').toLowerCase();
                const destDir = `${FileSystem.documentDirectory}covers`;
                try { await FileSystem.makeDirectoryAsync(destDir, { intermediates: true }); } catch (e) { }
                const localCover = `${destDir}/${book.id}.${extMatch}`;
                const info = await FileSystem.getInfoAsync(localCover);
                if (!info.exists) {
                    console.log(`[saveLocalDownload] Downloading cover from ${coverUrl} to ${localCover}`);
                    await FileSystem.downloadAsync(coverUrl, localCover);
                    console.log(`[saveLocalDownload] Cover downloaded successfully for book: ${book.id}`);
                } else {
                    console.log(`[saveLocalDownload] Cover already exists at ${localCover}`);
                }
                coverLocalPath = localCover;
            } catch (e) {
                console.warn('saveLocalDownload: failed to download cover', e);
            }
        } else {
            console.log(`[saveLocalDownload] No coverUrl provided for book: ${book.id}`);
        }

        // Save offline book metadata
        const bookCacheKey = `offline:book:${book.id}`;
        try {
            const bookMeta = { id: book.id, title: title || book.title || '', coverUrl: coverUrl || book.coverUrl || '', coverLocalPath };
            await AsyncStorage.setItem(bookCacheKey, JSON.stringify(bookMeta));
            console.log(`[saveLocalDownload] Book metadata persisted: ${bookCacheKey}`, bookMeta);
        } catch (e) {
            console.warn('saveLocalDownload: failed to persist book metadata', e);
        }

        try { DeviceEventEmitter.emit('downloads:changed', { bookId: book.id, userId }); } catch (e) { }

        console.log(`[saveLocalDownload] Completed successfully for book: ${book.id}`);
        return true;
    } catch (e) {
        console.warn('saveLocalDownload error', e);
        return false;
    }
};

export const saveOfflineBook = async (book) => {
    if (!book || !book.id) return false;
    try {
        console.log(`[saveOfflineBook] Saving offline metadata for book: ${book.id}`);

        let coverLocalPath = null;
        const coverUrl = book.coverUrl || book.cover || '';
        if (coverUrl) {
            try {
                const extMatch = (coverUrl.split('?')[0].split('.').pop() || 'jpg').toLowerCase();
                const destDir = `${FileSystem.documentDirectory}covers`;
                try { await FileSystem.makeDirectoryAsync(destDir, { intermediates: true }); } catch (e) { }
                const localCover = `${destDir}/${book.id}.${extMatch}`;
                const info = await FileSystem.getInfoAsync(localCover);
                if (!info.exists) {
                    console.log(`[saveOfflineBook] Downloading cover from ${coverUrl} to ${localCover}`);
                    await FileSystem.downloadAsync(coverUrl, localCover);
                    console.log(`[saveOfflineBook] Cover downloaded successfully for book: ${book.id}`);
                } else {
                    console.log(`[saveOfflineBook] Cover already exists at ${localCover}`);
                }
                coverLocalPath = localCover;
            } catch (e) {
                console.warn('saveOfflineBook: failed to download cover', e);
            }
        } else {
            console.log(`[saveOfflineBook] No coverUrl for book: ${book.id}`);
        }

        const bookMeta = { id: book.id, title: book.title || '', coverUrl: coverUrl || '', coverLocalPath };
        try {
            await AsyncStorage.setItem(`offline:book:${book.id}`, JSON.stringify(bookMeta));
            console.log(`[saveOfflineBook] Metadata saved for book: ${book.id}`, bookMeta);
        } catch (e) {
            console.warn('saveOfflineBook: persist failed', e);
        }
        return true;
    } catch (e) {
        console.warn('saveOfflineBook error', e);
        return false;
    }
};

/**
 * Remove all local downloads and cached metadata for a user.
 * - Deletes files referenced in offline:downloads:<userId>
 * - Deletes offline:book:<bookId> entries and covers
 * - Removes offline:downloads:<userId> and offline:userCollections:<userId> keys
 * - Emits 'downloads:changed' with { userId }
 */
export const removeAllLocalDownloadsForUser = async (userId) => {
    const deletedFiles = [];
    const removedKeys = [];
    if (!userId) return { deletedFiles, removedKeys };

    try {
        const downloadsCacheKey = `offline:downloads:${userId}`;
        let mapping = {};
        try {
            const raw = await AsyncStorage.getItem(downloadsCacheKey);
            mapping = raw ? JSON.parse(raw) : {};
        } catch (e) {
            mapping = {};
        }

        // Delete each mapped file and offline book metadata + covers
        const booksDir = `${FileSystem.documentDirectory}books`;
        const coversDir = `${FileSystem.documentDirectory}covers`;

        for (const key of Object.keys(mapping || {})) {
            // treat key as filename or path
            try {
                const candidates = [
                    key,
                    key.replace(/^file:\/\//, ''),
                    `${booksDir}/${key.split('/').pop()}`,
                    decodeURIComponent(key),
                    encodeURIComponent(key)
                ];
                for (const p of candidates) {
                    if (!p) continue;
                    try {
                        const info = await FileSystem.getInfoAsync(p);
                        if (info.exists) {
                            await FileSystem.deleteAsync(p, { idempotent: true });
                            deletedFiles.push(p);
                        }
                    } catch (e) { }
                }
            } catch (e) { }
            // remove associated offline:book metadata and cover files if we know the book id
            const bookId = mapping[key];
            if (bookId) {
                try { await AsyncStorage.removeItem(`offline:book:${bookId}`); removedKeys.push(`offline:book:${bookId}`); } catch (e) { }
                // remove cover files matching bookId.*
                try {
                    const covInfo = await FileSystem.getInfoAsync(coversDir);
                    if (covInfo.exists) {
                        const files = await FileSystem.readDirectoryAsync(coversDir);
                        for (const f of files) {
                            if (f.startsWith(`${bookId}.`)) {
                                const full = `${coversDir}/${f}`;
                                try {
                                    await FileSystem.deleteAsync(full, { idempotent: true });
                                    deletedFiles.push(full);
                                } catch (e) { }
                            }
                        }
                    }
                } catch (e) { }
            }
        }

        // Remove the downloads mapping and user collections key
        try { await AsyncStorage.removeItem(downloadsCacheKey); removedKeys.push(downloadsCacheKey); } catch (e) { }
        try { await AsyncStorage.removeItem(`offline:userCollections:${userId}`); removedKeys.push(`offline:userCollections:${userId}`); } catch (e) { }

        // Aggressively delete any remaining local files in the books and covers directories
        try {
            const booksInfo = await FileSystem.getInfoAsync(booksDir);
            if (booksInfo.exists) {
                const files = await FileSystem.readDirectoryAsync(booksDir);
                for (const f of files) {
                    const full = `${booksDir}/${f}`;
                    try {
                        await FileSystem.deleteAsync(full, { idempotent: true });
                        deletedFiles.push(full);
                        console.log('removeAllLocalDownloadsForUser: deleted book file', full);
                    } catch (e) {
                        // ignore per-file delete errors
                    }
                }
            }
        } catch (e) { }

        try {
            const covInfo = await FileSystem.getInfoAsync(coversDir);
            if (covInfo.exists) {
                const files = await FileSystem.readDirectoryAsync(coversDir);
                for (const f of files) {
                    const full = `${coversDir}/${f}`;
                    try {
                        await FileSystem.deleteAsync(full, { idempotent: true });
                        deletedFiles.push(full);
                        console.log('removeAllLocalDownloadsForUser: deleted cover file', full);
                    } catch (e) {
                        // ignore per-file delete errors
                    }
                }
            }
        } catch (e) { }

        try { DeviceEventEmitter.emit('downloads:changed', { userId }); } catch (e) { }

    } catch (e) {
        console.warn('removeAllLocalDownloadsForUser error', e);
    }

    return { deletedFiles, removedKeys };
};

export default { removeLocalDownloadsForUser, saveLocalDownload, saveOfflineBook, removeAllLocalDownloadsForUser };