// src/screens/main/UploadScreen.js

import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
    Alert,
    Switch,
    Modal,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { UploadCloud, Image as ImageIcon, FileText, X, BookOpen, User, CheckCircle } from 'react-native-feather';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { getCurrentUser } from '../../firebase/auth';
import { addBook, getBook, updateBook } from '../../firebase/firestore'; // Firestore functions
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { uploadBookWithCover, uploadPhotoToCloudinary } from '../../cloudinary/upload'; // ← NEW: Cloudinary upload
import Pdf from 'react-native-pdf';

const UploadScreen = ({ route, navigation }) => {
    // re-render on theme change
    useGlobalStyles();
    const styles = getStyles(colors);

    const paramBook = route.params?.book || null;
    const paramBookId = route.params?.bookId || paramBook?.id || null;
    const [editMode, setEditMode] = useState(!!paramBookId);
    const [title, setTitle] = useState('');
    const [author, setAuthor] = useState('');
    const [description, setDescription] = useState('');
    const [genre, setGenre] = useState('');
    const [coverImage, setCoverImage] = useState(null); // URI string
    const [bookFile, setBookFile] = useState(null);     // { uri, name, size, fileFormat }
    const [uploading, setUploading] = useState(false);
    const [isPremium, setIsPremium] = useState(false);
    const [showPdfPreview, setShowPdfPreview] = useState(false);
    const [pdfPreviewUri, setPdfPreviewUri] = useState(null);
    const [pdfPreviewValid, setPdfPreviewValid] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);

    // Categories (genres) fetched from Firestore with local fallback
    const fallbackGenres = ['Fiction', 'Non-Fiction', 'Mystery', 'Sci-Fi'];
    const [categories, setCategories] = useState(fallbackGenres);

    useEffect(() => {
        let mounted = true;
        const loadCategories = async () => {
            try {
                const colRef = collection(db, 'categories');
                const snap = await getDocs(colRef);
                const cats = snap.docs.map(d => {
                    const data = d.data() || {};
                    const txt = (data.text || data.name || data.title || d.id || '').toString().trim();
                    return txt;
                }).filter(Boolean);

                const unique = Array.from(new Set(cats)).sort((a, b) => a.localeCompare(b));
                if (mounted && unique && unique.length) setCategories(unique);
            } catch (e) {
                console.warn('[UploadScreen] failed to load categories from Firestore', e);
            }
        };

        loadCategories();
        return () => { mounted = false; };
    }, []);

    // Pick PDF file
    const pickBookFile = async () => {
        try {
            setBookFile(null);
            setPdfPreviewUri(null);
            setPdfPreviewValid(false);
            console.log('[UploadScreen] pickBookFile started');
            const result = await DocumentPicker.getDocumentAsync({
                type: 'application/pdf',
                copyToCacheDirectory: true,
            });

            console.log('[UploadScreen] DocumentPicker result:', JSON.stringify(result, null, 2));

            // result has shape: { type: 'success'|'cancel', uri, name, size } or { canceled: true }
            if (result?.canceled === true) {
                console.log('[UploadScreen] User canceled file selection');
                return;
            }

            let fileUri = null;
            let fileName = null;
            let fileSize = null;

            // Some platforms return { assets: [{ uri, name, size, mimeType }], canceled: false }
            if (result && Array.isArray(result.assets) && result.assets.length > 0) {
                const asset = result.assets[0];
                fileUri = asset.uri;
                fileName = asset.name || (fileUri ? fileUri.split('/').pop() : 'file.pdf');
                fileSize = asset.size || 0;
            } else if (result && (result.type === 'success' || result.uri)) {
                fileUri = result.uri;
                fileName = result.name || (result.uri ? result.uri.split('/').pop() : 'file.pdf');
                fileSize = result.size || 0;
            } else {
                console.log('[UploadScreen] No valid result');
                return;
            }

            // Show preview modal for user to verify the PDF
            console.log('[UploadScreen] Showing PDF preview:', { uri: fileUri, name: fileName });
            setPdfPreviewUri(fileUri);
            setPreviewLoading(true);
            setShowPdfPreview(true);

            // Store temp data for confirmation
            setBookFile({
                uri: fileUri,
                name: fileName,
                size: fileSize,
                fileFormat: 'pdf',
                tempFile: true, // Mark as temp until user confirms preview
            });
        } catch (error) {
            console.error('[UploadScreen] pickBookFile error:', error);
            Alert.alert('Error', 'Could not select file');
        }
    };

    // Called when PDF preview loads successfully
    const handlePdfLoadSuccess = () => {
        console.log('[UploadScreen] PDF preview loaded successfully');
        setPreviewLoading(false);
        setPdfPreviewValid(true);
    };

    // Called when PDF preview fails to load
    const handlePdfLoadError = (error) => {
        console.error('[UploadScreen] PDF preview failed:', error);
        setPreviewLoading(false);
        setPdfPreviewValid(false);
        Alert.alert('Invalid PDF', 'This file is corrupted or not a valid PDF. Please select another file.', [
            {
                text: 'Try Another File',
                onPress: () => {
                    setShowPdfPreview(false);
                    setPdfPreviewUri(null);
                    setBookFile(null);
                },
            },
        ]);
    };

    // User confirms the PDF is valid
    const confirmPdfSelection = () => {
        if (bookFile) {
            // Remove temp flag
            setBookFile({ ...bookFile, tempFile: false });
            setShowPdfPreview(false);
            setPdfPreviewUri(null);
        }
    };

    // Pick cover image
    const pickCoverImage = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                allowsEditing: true,
                aspect: [3, 4],
                quality: 0.8,
            });

            if (!result.canceled && result.assets?.[0]) {
                setCoverImage(result.assets[0].uri);
                s
            }
        } catch (error) {
            Alert.alert('Error', 'Could not select image');
        }
    };

    // Load book data when editing
    useEffect(() => {
        const load = async () => {
            if (paramBook) {
                setTitle(paramBook.title || '');
                setAuthor(paramBook.author || '');
                setDescription(paramBook.description || '');
                setGenre(paramBook.genre || '');
                setIsPremium(!!paramBook.isPremium);
                setCoverImage(paramBook.coverUrl || null);
                // Do not set bookFile unless user selects a new one
            } else if (paramBookId) {
                const b = await getBook(paramBookId);
                if (b) {
                    setTitle(b.title || '');
                    setAuthor(b.author || '');
                    setDescription(b.description || '');
                    setGenre(b.genre || '');
                    setIsPremium(!!b.isPremium);
                    setCoverImage(b.coverUrl || null);
                }
            }
        };
        load();
    }, [paramBook, paramBookId]);

    // Handle upload
    const handleUpload = async () => {
        if (!title || !author || !description || !genre || !coverImage || !bookFile) {
            Alert.alert('Missing Information', 'Please complete all fields and select files');
            return;
        }

        setUploading(true);

        try {
            const user = getCurrentUser();
            if (!user) {
                Alert.alert('Not Logged In', 'Please sign in to upload books');
                navigation.navigate('Login');
                return;
            }

            const bookData = {
                title: title.trim(),
                author: author.trim(),
                description: description.trim(),
                genre,
                isPremium,
                uploaderId: user.uid,
                uploaderName: user.displayName || user.email.split('@')[0],
                uploaderEmail: user.email,
                fileFormat: bookFile.fileFormat,
                fileName: bookFile.name,
                fileSize: bookFile.size,
                language: 'English',
                tags: [],
            };

            // show uploading state via button/loading spinner instead of a blocking Alert
            console.log('Uploading: sharing your book with the community');

            // If editing existing book
            if (editMode && paramBookId) {
                const updates = {
                    title: title.trim(),
                    author: author.trim(),
                    description: description.trim(),
                    genre,
                    isPremium,
                };

                // If user selected a new cover or file, upload them
                if (coverImage && coverImage !== (paramBook?.coverUrl || '')) {
                    const coverUpload = await uploadPhotoToCloudinary(coverImage);
                    if (coverUpload.success) updates.coverUrl = coverUpload.url;
                }

                if (bookFile) {
                    const uploadResult = await uploadBookWithCover({ ...bookData, title: bookData.title }, coverImage, bookFile.uri);
                    if (!uploadResult.success) throw new Error(uploadResult.error || 'Upload failed');
                    updates.bookUrl = uploadResult.bookData.bookUrl;
                    updates.coverUrl = uploadResult.bookData.coverUrl;
                }

                const res = await updateBook(paramBookId, updates);
                if (!res.success) throw new Error(res.error || 'Failed to update book');
                Alert.alert('Saved', 'Book updated successfully');
                navigation.goBack();
            } else {
                // New upload flow
                // Upload to Cloudinary (cover + PDF)
                const uploadResult = await uploadBookWithCover(bookData, coverImage, bookFile.uri);

                if (!uploadResult.success) {
                    throw new Error(uploadResult.error || 'Upload to Cloudinary failed');
                }

                // Save metadata + Cloudinary URLs to Firestore
                const saveResult = await addBook(uploadResult.bookData);

                if (!saveResult.success) {
                    throw new Error(saveResult.error || 'Failed to save to database');
                }

                // Clear all input fields
                setTitle('');
                setAuthor('');
                setDescription('');
                setGenre('');
                setCoverImage(null);
                setBookFile(null);
                setIsPremium(false);

                Alert.alert('Success', 'Book uploaded successfully!', [
                    {
                        text: 'View Profile',
                        onPress: () => navigation.navigate('ProfileTab'),
                    },
                    {
                        text: 'OK',
                        onPress: () => navigation.navigate('HomeTab'),
                    },
                ]);
            }
        } catch (error) {
            console.error('Upload failed:', error);
            Alert.alert('Upload Failed', error.message || 'Something went wrong');
        } finally {
            setUploading(false);
        }
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.header}>
                    <Text style={styles.headerTitle}>Share a Book</Text>
                    <Text style={styles.headerSubtitle}>Upload your digital book</Text>
                </View>

                {/* Book File */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>1. Select Book File (PDF)</Text>
                    <TouchableOpacity style={styles.fileContainer} onPress={pickBookFile}>
                        {bookFile ? (
                            <View style={styles.fileSelected}>
                                <FileText size={24} color={colors.primary} />
                                <View style={styles.fileInfo}>
                                    <Text style={styles.fileName} numberOfLines={1}>{bookFile.name}</Text>
                                    <Text style={styles.fileSize}>{(bookFile.size / 1024).toFixed(0)} KB • PDF</Text>
                                </View>
                                <TouchableOpacity style={styles.removeButton} onPress={() => setBookFile(null)}>
                                    <X size={20} color={colors.error} />
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.filePlaceholder}>
                                <UploadCloud size={40} color={colors.textLight} />
                                <Text style={styles.filePlaceholderText}>Tap to select PDF file</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    {bookFile && (
                        <View style={styles.statusMessage}>
                            <CheckCircle size={16} color={colors.success} />
                            <Text style={styles.statusText}>File selected: {bookFile.name} ✓</Text>
                        </View>
                    )}
                </View>

                {/* Cover Image */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>2. Select Cover Image</Text>
                    <TouchableOpacity style={styles.coverContainer} onPress={pickCoverImage}>
                        {coverImage ? (
                            <View style={styles.coverWithRemove}>
                                <Image source={{ uri: coverImage }} style={styles.coverImage} />
                                <TouchableOpacity style={styles.removeButton} onPress={() => setCoverImage(null)}>
                                    <X size={20} color="#fff" />
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.coverPlaceholder}>
                                <ImageIcon size={40} color={colors.textLight} />
                                <Text style={styles.coverPlaceholderText}>Tap to add cover</Text>
                            </View>
                        )}
                    </TouchableOpacity>
                    {coverImage && (
                        <View style={styles.statusMessage}>
                            <CheckCircle size={16} color={colors.success} />
                            <Text style={styles.statusText}>Cover image selected</Text>
                        </View>
                    )}
                </View>

                {/* Book Details */}
                <View style={styles.section}>
                    <Text style={styles.sectionTitle}>3. Book Details</Text>
                    <Input label="Book Title" placeholder="Enter book title" value={title} onChangeText={setTitle} />
                    <Input label="Author" placeholder="Enter author name" value={author} onChangeText={setAuthor} />
                    <Input
                        label="Description"
                        placeholder="Describe the book..."
                        value={description}
                        onChangeText={setDescription}
                        multiline
                        numberOfLines={3}
                    />
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                        <Text style={{ fontSize: 16, color: colors.text }}>Secure (only for secure users)</Text>
                        <Switch value={isPremium} onValueChange={setIsPremium} />
                    </View>
                    <Text style={styles.fieldLabel}>Genre</Text>
                    <View style={styles.genreContainer}>
                        {categories.map((g) => (
                            <TouchableOpacity
                                key={g}
                                style={[styles.genreButton, genre === g && styles.genreButtonActive]}
                                onPress={() => setGenre(g)}
                            >
                                <Text style={[styles.genreButtonText, genre === g && styles.genreButtonTextActive]}>
                                    {g}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </View>
                </View>

                {/* Upload Button */}
                <View style={styles.uploadSection}>
                    <Button
                        title={uploading ? (editMode ? "Saving..." : "Uploading...") : (editMode ? "Save Changes" : "Share Book")}
                        onPress={handleUpload}
                        loading={uploading}
                        disabled={uploading || !title || !author || !description || !genre}
                    />
                    {((!editMode && (!coverImage || !bookFile)) || !title || !author || !description || !genre) && (
                        <Text style={styles.missingFields}>Please complete all required fields</Text>
                    )}
                </View>
            </ScrollView>

            {/* PDF Preview Modal */}
            <Modal
                visible={showPdfPreview}
                animationType="slide"
                onRequestClose={() => {
                    setShowPdfPreview(false);
                    setPdfPreviewUri(null);
                    setBookFile(null);
                }}
                presentationStyle="fullScreen"
            >
                <SafeAreaView style={{ flex: 1, backgroundColor: colors.surface }}>
                    <View style={styles.previewHeader}>
                        <TouchableOpacity
                            onPress={() => {
                                setShowPdfPreview(false);
                                setPdfPreviewUri(null);
                                setBookFile(null);
                            }}
                        >
                            <X size={24} color={colors.text} />
                        </TouchableOpacity>
                        <Text style={styles.previewTitle}>Preview PDF</Text>
                        <View style={{ width: 24 }} />
                    </View>

                    {previewLoading && (
                        <View style={styles.previewLoadingContainer}>
                            <ActivityIndicator size="large" color={colors.primary} />
                            <Text style={styles.previewLoadingText}>Loading PDF...</Text>
                        </View>
                    )}

                    {pdfPreviewUri && (
                        <Pdf
                            source={{ uri: pdfPreviewUri }}
                            style={styles.pdfViewer}
                            onLoadComplete={handlePdfLoadSuccess}
                            onError={handlePdfLoadError}
                        />
                    )}

                    {pdfPreviewValid && (
                        <View style={styles.previewButtonsContainer}>
                            <TouchableOpacity
                                style={styles.continueButton}
                                onPress={confirmPdfSelection}
                            >
                                <CheckCircle size={20} color="#fff" />
                                <Text style={styles.continueButtonText}>Continue with this PDF</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={styles.tryAnotherButton}
                                onPress={() => {
                                    setShowPdfPreview(false);
                                    setPdfPreviewUri(null);
                                    setBookFile(null);
                                }}
                            >
                                <X size={20} color={colors.text} />
                                <Text style={styles.tryAnotherButtonText}>Select Different File</Text>
                            </TouchableOpacity>
                        </View>
                    )}
                </SafeAreaView>
            </Modal>
        </SafeAreaView>
    );
};

// Styles remain the same
const getStyles = (c) => StyleSheet.create({
    // ... (keep exactly as before)
    scrollContent: { paddingBottom: 40 },
    header: { padding: 20, alignItems: 'center' },
    headerTitle: { fontSize: 28, fontWeight: 'bold', color: colors.primary, marginBottom: 8 },
    headerSubtitle: { fontSize: 16, color: colors.textLight },
    section: { padding: 16, marginBottom: 16 },
    sectionTitle: { fontSize: 18, fontWeight: '600', color: colors.text, marginBottom: 12 },
    fileContainer: { backgroundColor: colors.background, borderRadius: 12, borderWidth: 2, borderColor: colors.border, borderStyle: 'dashed', padding: 20, minHeight: 120 },
    fileSelected: { flexDirection: 'row', alignItems: 'center', marginRight: 12 },
    fileInfo: { flex: 1 },
    fileName: { fontSize: 16, fontWeight: '500', color: colors.text, marginBottom: 4 },
    fileSize: { fontSize: 14, color: colors.textLight },
    filePlaceholder: { alignItems: 'center', justifyContent: 'center', padding: 20 },
    filePlaceholderText: { fontSize: 16, color: colors.text, marginTop: 12 },
    coverContainer: { height: 200, borderRadius: 12, backgroundColor: colors.background, borderWidth: 2, borderColor: colors.border, borderStyle: 'dashed', overflow: 'hidden' },
    coverWithRemove: { position: 'relative', width: '100%', height: '100%' },
    coverImage: { width: '100%', height: '100%' },
    removeButton: { position: 'absolute', top: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.5)', width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
    coverPlaceholder: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    coverPlaceholderText: { fontSize: 16, color: colors.text, marginTop: 12 },
    statusMessage: { flexDirection: 'row', alignItems: 'center', marginRight: 6, marginTop: 8, paddingLeft: 4 },
    statusText: { fontSize: 14, color: colors.success, fontWeight: '500' },
    previewHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    previewTitle: {
        fontSize: 18,
        fontWeight: '600',
        color: colors.text,
    },
    pdfViewer: {
        flex: 1,
    },
    previewLoadingContainer: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    previewLoadingText: {
        marginTop: 12,
        fontSize: 14,
        color: colors.text,
    },
    previewButtonsContainer: {
        padding: 16,
        gap: 12,
        borderTopWidth: 1,
        borderTopColor: colors.border,
    },
    continueButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.primary,
        paddingVertical: 14,
        borderRadius: 8,
        gap: 8,
    },
    continueButtonText: {
        color: '#fff',
        fontWeight: '600',
        fontSize: 16,
    },
    tryAnotherButton: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: colors.background,
        paddingVertical: 14,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: colors.border,
        gap: 8,
    },
    tryAnotherButtonText: {
        color: colors.text,
        fontWeight: '600',
        fontSize: 16,
    },
    fieldLabel: { fontSize: 14, fontWeight: '500', color: colors.text, marginBottom: 8 },
    genreContainer: { flexDirection: 'row', flexWrap: 'wrap', marginRight: 8 },
    genreButton: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: colors.background, borderRadius: 20 },
    genreButtonActive: { backgroundColor: colors.primary },
    genreButtonText: { fontSize: 14, color: colors.text },
    genreButtonTextActive: { color: '#fff', fontWeight: '500' },
    uploadSection: { padding: 16, marginTop: 16 },
    missingFields: { fontSize: 14, color: colors.error, textAlign: 'center', marginTop: 12, fontStyle: 'italic' },
});

export default UploadScreen;