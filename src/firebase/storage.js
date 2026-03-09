// src/firebase/storage.js

import { storage } from './config';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';

/**
 * Uploads a file using XMLHttpRequest to reliably get a blob from local URIs
 * (fixes the common "storage/unknown" error in Expo)
 */
export const uploadFile = async (uri, path, filename) => {
    // Helper to get blob using XMLHttpRequest (works reliably in Expo)
    const getBlob = (fileUri) => {
        return new Promise((resolve, reject) => {
            if (!fileUri) {
                return reject(new Error('File URI is empty or undefined'));
            }
            const xhr = new XMLHttpRequest();
            xhr.onload = () => {
                resolve(xhr.response);
            };
            xhr.onerror = () => {
                reject(new TypeError('Network request failed'));
            };
            xhr.responseType = 'blob';
            xhr.open('GET', fileUri, true);
            xhr.send(null);
        });
    };

    try {
        console.log('Uploading file:', { uri, path, filename });

        if (!uri || uri === 'undefined' || uri === '') {
            throw new Error(`Invalid URI provided: ${uri}`);
        }

        const blob = await getBlob(uri);
        console.log('Blob created successfully:', blob.size, 'bytes');

        // Create reference in Firebase Storage
        const storageRef = ref(storage, `${path}/${filename}`);

        // Upload the blob
        console.log('Starting upload to:', `${path}/${filename}`);
        const snapshot = await uploadBytes(storageRef, blob);
        console.log('Upload completed:', snapshot.metadata.fullPath);

        // Get download URL
        const downloadURL = await getDownloadURL(snapshot.ref);
        console.log('Download URL obtained:', downloadURL);

        // Optional: Release blob to free memory (some environments support it)
        if (typeof blob.close === 'function') {
            blob.close();
        }

        return {
            success: true,
            url: downloadURL,
            path: `${path}/${filename}`,
        };
    } catch (error) {
        console.error('Error uploading file:', error.message || error);
        return {
            success: false,
            error: error.message || 'Unknown upload error',
            code: error.code || 'unknown',
        };
    }
};
/**
 * Uploads both cover image and book file (PDF/EPUB)
 */
export const uploadBookWithCover = async (bookData, coverUri, bookFileUri) => {
    try {
        const userId = bookData.uploaderId;
        const timestamp = Date.now();

        console.log('Starting book upload process for user:', userId);

        // 1. Upload cover image
        const coverFilename = `cover_${userId}_${timestamp}.jpg`;
        const coverResult = await uploadFile(coverUri, 'book_covers', coverFilename);

        if (!coverResult.success) {
            throw new Error(`Failed to upload cover: ${coverResult.error}`);
        }
        console.log('Cover uploaded:', coverResult.url);

        // 2. Upload book file
        const fileExt = bookData.fileFormat === 'epub' ? 'epub' : 'pdf';
        const bookFilename = `book_${userId}_${timestamp}.${fileExt}`;
        const bookResult = await uploadFile(bookFileUri, 'book_files', bookFilename);

        if (!bookResult.success) {
            throw new Error(`Failed to upload book file: ${bookResult.error}`);
        }
        console.log('Book file uploaded:', bookResult.url);

        // 3. Return combined data
        const finalBookData = {
            ...bookData,
            coverImage: coverResult.url,
            coverPath: coverResult.path,
            fileUrl: bookResult.url,
            filePath: bookResult.path,
            fileSize: bookData.fileSize || 0,
            uploadedAt: new Date().toISOString(),
        };

        return {
            success: true,
            bookData: finalBookData,
            coverUrl: coverResult.url,
            fileUrl: bookResult.url,
        };
    } catch (error) {
        console.error('Error in uploadBookWithCover:', error);
        return {
            success: false,
            error: error.message || 'Upload process failed',
        };
    }
};