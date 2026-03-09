import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
    Alert,
    TextInput,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Maximize2, Minimize2 } from 'react-native-feather';
import Pdf from 'react-native-pdf';
import * as FileSystem from 'expo-file-system';
import colors from '../../styles/colors';
import { useGlobalStyles } from '../../styles/global';
import * as ScreenOrientation from 'expo-screen-orientation';
import { useScreenshotPrevention } from '../../hooks/useScreenshotPrevention';
import { useTheme } from '../../context/ThemeContext';

const PDFViewerScreen = ({ route, navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const { mode } = useTheme();
    const {
        bookUrl,
        bookTitle,
        isLocal = false,
        localUri = null,
        fileUrl = null,
    } = route.params || {};

    const sourceUri = isLocal ? localUri : fileUrl || bookUrl;

    const [secureUri, setSecureUri] = useState(null);
    const [loading, setLoading] = useState(true);
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(0);
    const [fullscreen, setFullscreen] = useState(false);

    const pdfRef = useRef(null);
    const [initialPage, setInitialPage] = useState(1);
    const [jumpValue, setJumpValue] = useState('');
    const [showJumpSheet, setShowJumpSheet] = useState(false);

    // Prevent screenshots and screen recording at native OS level
    useScreenshotPrevention(true);

    /* Allow landscape only while in the PDF viewer. On mount allow both orientations, lock
       to landscape when entering fullscreen, and revert to portrait when leaving the screen. */
    useEffect(() => {
        let mounted = true;
        const enablePdfOrientation = async () => {
            try {
                // Allow both portrait and landscape while viewing PDFs
                await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.ALL);
            } catch (e) {
                console.warn('[PDFViewer] failed to set orientation to ALL', e);
            }
        };

        enablePdfOrientation();

        return () => {
            // Ensure we revert to portrait-only when leaving the PDF viewer
            ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => { });
            mounted = false;
        };
    }, []);

    useEffect(() => {
        const setOrientationForFullscreen = async () => {
            try {
                if (fullscreen) {
                    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE);
                } else {
                    // allow rotation again when exiting fullscreen so user can view in portrait
                    await ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.ALL);
                }
            } catch (e) {
                console.warn('[PDFViewer] failed to update orientation for fullscreen state', e);
            }
        };

        setOrientationForFullscreen();
    }, [fullscreen]);

    /* ================= TAB BAR VISIBILITY ================= */
    useEffect(() => {
        const parent = navigation.getParent();
        if (!parent) return;

        // Hide tab bar in PDF viewer screen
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

    /* ================= PDF PREP ================= */
    useEffect(() => {
        if (!sourceUri) return;

        const preparePdf = async () => {
            try {
                setLoading(true);

                if (sourceUri.startsWith('http')) {
                    const filePath =
                        FileSystem.cacheDirectory + `pdf_${Date.now()}.pdf`;

                    const { uri } = await FileSystem.downloadAsync(
                        sourceUri,
                        filePath
                    );

                    setSecureUri(uri);
                } else {
                    setSecureUri(sourceUri);
                }
            } catch (error) {
                console.error(error);
                Alert.alert('Error', 'Unable to load PDF');
            } finally {
                setLoading(false);
            }
        };

        preparePdf();
    }, [sourceUri]);

    /* Load last-read page for this PDF (if any) */
    useEffect(() => {
        const loadLastPage = async () => {
            if (!sourceUri) return;
            try {
                const key = `pdf_last_page:${encodeURIComponent(sourceUri)}`;
                const v = await AsyncStorage.getItem(key);
                if (v) {
                    const p = parseInt(v, 10);
                    if (p > 0) {
                        setInitialPage(p);
                        setCurrentPage(p);
                        // If pdfRef is ready, try to set page when possible
                        if (pdfRef.current && pdfRef.current.setPage) {
                            pdfRef.current.setPage(p);
                        }
                    }
                }
            } catch (e) {
                console.warn('Failed to load last page', e);
            }
        };

        loadLastPage();
    }, [sourceUri, secureUri]);

    /* ================= CALLBACKS ================= */
    const onLoadComplete = useCallback((pages) => {
        setTotalPages(pages);
    }, []);

    const onPageChanged = useCallback((page) => {
        setCurrentPage(page);
        const save = async () => {
            try {
                const key = `pdf_last_page:${encodeURIComponent(sourceUri)}`;
                await AsyncStorage.setItem(key, String(page));
            } catch (e) {
                console.warn('Failed to save last page', e);
            }
        };
        save();
    }, [sourceUri]);

    const onError = useCallback((error) => {
        console.error('PDF error:', error);
        Alert.alert('Error', 'Failed to render PDF');
    }, []);

    const jumpToPage = useCallback(() => {
        const p = parseInt(jumpValue, 10);
        if (!p || p < 1 || (totalPages && p > totalPages)) {
            Alert.alert('Invalid page', 'Please enter a valid page number');
            return;
        }

        if (pdfRef.current && pdfRef.current.setPage) {
            pdfRef.current.setPage(p);
        }

        setCurrentPage(p);
        AsyncStorage.setItem(`pdf_last_page:${encodeURIComponent(sourceUri)}`, String(p)).catch(() => { });
        setJumpValue('');
    }, [jumpValue, totalPages, sourceUri]);

    if (!secureUri) {
        return (
            <SafeAreaView style={styles.container}>
                <View style={styles.center}>
                    <Text style={styles.errorText}>PDF not found</Text>
                    <TouchableOpacity
                        style={styles.backButton}
                        onPress={() => navigation.goBack()}
                    >
                        <Text style={styles.backButtonText}>Go Back</Text>
                    </TouchableOpacity>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView
            style={styles.container}
            edges={fullscreen ? [] : ['top']}
        >
            {/* HEADER */}
            {!fullscreen && (
                <View style={styles.header}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        style={styles.icon}
                    >
                        <ArrowLeft size={24} color={colors.text} />
                    </TouchableOpacity>

                    <Text style={styles.headerTitle} numberOfLines={1}>
                        {bookTitle || 'PDF Viewer'}
                    </Text>

                    <TouchableOpacity
                        onPress={() => setFullscreen(true)}
                        style={styles.icon}
                    >
                        <Maximize2 size={22} color={colors.text} />
                    </TouchableOpacity>
                </View>
            )}

            {/* LOADER */}
            {loading && (
                <View style={styles.loadingOverlay}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            )}

            {/* PDF */}
            <View style={styles.pdfWrapper}>
                <Pdf
                    ref={pdfRef}
                    source={{ uri: secureUri }}
                    page={initialPage}
                    onLoadComplete={onLoadComplete}
                    onPageChanged={onPageChanged}
                    onError={onError}
                    style={styles.pdf}
                    enablePaging
                    fitWidth
                />

                {/* EXIT FULLSCREEN */}
                {fullscreen && (
                    <TouchableOpacity
                        style={styles.exitFullscreen}
                        onPress={() => setFullscreen(false)}
                    >
                        <Minimize2 size={26} color="#fff" />
                    </TouchableOpacity>
                )}
            </View>

            {/* PAGINATION */}
            {!fullscreen && totalPages > 0 && (
                <View style={styles.paginationBar}>
                    <Text style={styles.pageText}>
                        Page {currentPage} of {totalPages}
                    </Text>

                    <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                        <TouchableOpacity
                            style={styles.jumpOpenButton}
                            onPress={() => setShowJumpSheet(true)}
                        >
                            <Text style={styles.jumpOpenButtonText}>Jump to page</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}

            {/* Bottom sheet jumper */}
            {showJumpSheet && (
                <View style={styles.bottomSheet}>
                    <View style={styles.sheetHandle} />
                    <Text style={styles.sheetTitle}>Jump to page</Text>
                    <TextInput
                        value={jumpValue}
                        onChangeText={setJumpValue}
                        placeholder="Enter page number"
                        keyboardType="numeric"
                        style={styles.jumpInput}
                        placeholderTextColor={colors.textLight}
                    />
                    <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 12 }}>
                        <TouchableOpacity
                            style={styles.sheetCancel}
                            onPress={() => setShowJumpSheet(false)}
                        >
                            <Text style={{ color: colors.text, marginRight: 12 }}>Cancel</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={styles.jumpButton}
                            onPress={() => {
                                jumpToPage();
                                setShowJumpSheet(false);
                            }}
                        >
                            <Text style={styles.jumpButtonText}>Go</Text>
                        </TouchableOpacity>
                    </View>
                </View>
            )}
        </SafeAreaView>
    );
};

export default PDFViewerScreen;

/* ================= STYLES ================= */

const getStyles = (c) => StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: colors.surface,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
    },
    headerTitle: {
        flex: 1,
        textAlign: 'center',
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
    },
    icon: {
        width: 40,
        height: 40,
        justifyContent: 'center',
        alignItems: 'center',
    },
    pdfWrapper: {
        flex: 1,
        position: 'relative',
    },
    pdf: {
        flex: 1,
        backgroundColor: '#fff',
    },
    exitFullscreen: {
        position: 'absolute',
        top: 20,
        right: 20,
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(0,0,0,0.65)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    paginationBar: {
        paddingVertical: 10,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        alignItems: 'center',
    },
    pageText: {
        fontSize: 14,
        fontWeight: '500',
        color: colors.text,
    },
    jumpRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginTop: 8,
    },
    jumpInput: {
        width: 80,
        height: 36,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 6,
        paddingHorizontal: 8,
        marginRight: 8,
        color: colors.text,
        backgroundColor: colors.surface,
    },
    jumpOpenButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 6,
    },
    jumpOpenButtonText: {
        color: '#fff',
        fontWeight: '600',
    },
    bottomSheet: {
        position: 'absolute',
        left: 12,
        right: 12,
        bottom: 12,
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.2,
        shadowRadius: 6,
        elevation: 10,
        zIndex: 9999,
    },
    sheetHandle: {
        width: 40,
        height: 4,
        backgroundColor: colors.border,
        alignSelf: 'center',
        borderRadius: 2,
        marginBottom: 12,
    },
    sheetTitle: {
        fontSize: 16,
        fontWeight: '600',
        color: colors.text,
        marginBottom: 8,
    },
    sheetCancel: {
        justifyContent: 'center',
    },
    jumpButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 6,
    },
    jumpButtonText: {
        color: '#fff',
        fontWeight: '600',
    },
    loadingOverlay: {
        ...StyleSheet.absoluteFillObject,
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colors.surface,
        zIndex: 10,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    errorText: {
        fontSize: 16,
        marginBottom: 16,
        color: colors.text,
    },
    backButton: {
        backgroundColor: colors.primary,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: 8,
    },
    backButtonText: {
        color: '#fff',
        fontWeight: '600',
    },
});
