// src/cloudinary/upload.js

const CLOUD_NAME = 'dxsvgvw8m'; // ← Replace with yours, e.g., 'dabc123'
const UPLOAD_PRESET = 'deja_vu_unsigned'; // ← Your unsigned preset name

/**
 * Upload a single file to Cloudinary
 * type: 'image' for covers, 'raw' for PDF/EPUB
 */
export const uploadToCloudinary = async (uri, type = 'image') => {
    const data = new FormData();

    // Helper: derive filename and mime type from URI
    const getFileInfo = (uri, fallbackName) => {
        try {
            const decoded = decodeURIComponent(uri);
            const parts = decoded.split('/');
            let name = parts.pop() || fallbackName;
            // For content:// URIs, name may be missing — keep fallback
            if (!name || name === 'document') name = fallbackName;

            // try to get extension
            const extMatch = name.match(/\.([^.]+)$/);
            const ext = extMatch ? extMatch[1].toLowerCase() : '';

            let mime = 'application/octet-stream';
            if (type === 'image') {
                if (ext === 'png') mime = 'image/png';
                else if (ext === 'jpg' || ext === 'jpeg') mime = 'image/jpeg';
                else if (ext === 'webp') mime = 'image/webp';
                else mime = 'image/jpeg';
            } else {
                if (ext === 'pdf') mime = 'application/pdf';
                else if (ext === 'epub') mime = 'application/epub+zip';
                else mime = 'application/octet-stream';
            }

            return { name, mime, ext };
        } catch (e) {
            return { name: fallbackName, mime: type === 'image' ? 'image/jpeg' : 'application/octet-stream', ext: '' };
        }
    };

    const fallbackName = type === 'image' ? 'cover.jpg' : 'book.file';
    const { name: filename, mime } = getFileInfo(uri, fallbackName);

    data.append('file', {
        uri,
        name: filename,
        type: mime,
    });

    data.append('upload_preset', UPLOAD_PRESET);
    // For unsigned uploads `use_filename` is not allowed — use filename_override
    // and provide a safe public_id (filename + timestamp) to avoid collisions.
    const baseName = filename.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]/gi, '_');
    const publicId = `${baseName}_${Date.now()}`;
    data.append('filename_override', filename);
    data.append('public_id', publicId);
    // Optional: organize in a folder
    data.append('folder', 'deja_vu');

    const resourceType = type === 'raw' ? 'raw' : 'image'; // 'auto' also works
    const url = `https://api.cloudinary.com/v1_1/${CLOUD_NAME}/${resourceType}/upload`;

    try {
        console.log('Uploading to Cloudinary:', { uri, type, filename, mime });

        const response = await fetch(url, {
            method: 'POST',
            body: data,
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error?.message || 'Upload failed');
        }

        console.log('Cloudinary success:', result.secure_url, 'public_id:', result.public_id);

        return {
            success: true,
            url: result.secure_url,
            publicId: result.public_id,
            originalFilename: result.original_filename || filename,
            format: result.format,
            size: result.bytes,
        };
    } catch (error) {
        console.error('Cloudinary error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Upload cover to Cloudinary and upload book file to proxy (MEGA) endpoint.
 * Update `PROXY_URL` below if your proxy path differs.
 */
const PROXY_URL = 'https://booksever-1.onrender.com/upload-book';

export const uploadBookWithCover = async (bookData, coverUri, bookFileUri) => {
    try {
        // 1) Upload cover to Cloudinary
        const coverResult = await uploadToCloudinary(coverUri, 'image');
        if (!coverResult.success) throw new Error(`Cover upload failed: ${coverResult.error}`);

        // 2) Upload book file to proxy (MEGA)
        if (!bookFileUri) throw new Error('Book file URI is required');

        const formData = new FormData();
        const titleBase = bookData && bookData.title ? bookData.title.replace(/[^a-z0-9]/gi, '_') : `book_${Date.now()}`;

        // detect extension and mime
        const lower = (bookFileUri || '').toLowerCase();
        let ext = 'pdf';
        if (lower.endsWith('.epub')) ext = 'epub';
        else if (lower.endsWith('.pdf')) ext = 'pdf';
        else {
            const m = (bookFileUri || '').match(/\.([^.?#]+)(?:[?#]|$)/);
            if (m && m[1]) ext = m[1].toLowerCase();
        }
        const mime = ext === 'epub' ? 'application/epub+zip' : 'application/pdf';
        const filename = `${titleBase}.${ext}`;

        formData.append('file', { uri: bookFileUri, name: filename, type: mime });
        formData.append('filename', filename);

        console.log('Uploading book to proxy', { url: PROXY_URL, filename, mime });

        const proxyResp = await fetch(PROXY_URL, { method: 'POST', body: formData });

        // read raw body for diagnostics
        const proxyText = await proxyResp.text();
        let proxyResult = null;
        try { proxyResult = proxyText ? JSON.parse(proxyText) : null; } catch (e) { proxyResult = null; }

        if (!proxyResp.ok || !proxyResult || !proxyResult.success) {
            console.error('Proxy upload failed', { status: proxyResp.status, body: proxyText, parsed: proxyResult });
            const msg = proxyResult?.error || proxyResult?.message || proxyText || `Proxy upload failed (status ${proxyResp.status})`;
            throw new Error(msg);
        }

        // 3) Combine results
        const finalBookData = {
            ...bookData,
            coverUrl: coverResult.url,
            bookUrl: proxyResult.bookUrl || proxyResult.url || null,
            coverPublicId: coverResult.publicId,
            uploadedAt: new Date().toISOString(),
        };

        return { success: true, bookData: finalBookData };
    } catch (error) {
        console.error('uploadBookWithCover error:', error);
        return { success: false, error: error.message };
    }
};

/**
 * Upload profile photo to Cloudinary
 */
export const uploadPhotoToCloudinary = async (uri) => {
    return uploadToCloudinary(uri, 'image');
};