import React from 'react';
import { View, Text, Modal, TouchableOpacity, StyleSheet } from 'react-native';
import colors from '../styles/colors';
import { useGlobalStyles } from '../styles/global';
import { useTheme } from '../context/ThemeContext';

const ExchangeUnlockModal = ({ visible, onClose, currentScore = 0, downloadCost = 3, onGoUpload = () => { }, canDownloadFree = false, onDownload = () => { } }) => {
    useGlobalStyles();
    const { mode } = useTheme();
    const styles = getStyles(colors, mode);

    const canDownloadWithScore = currentScore >= downloadCost;
    const canDownload = canDownloadFree || canDownloadWithScore;

    const remainingToNext = downloadCost - (currentScore % downloadCost);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <View style={styles.overlay}>
                <View style={styles.card}>
                    <Text style={styles.title}>Unlock this download</Text>
                    {canDownloadFree ? (
                        <Text style={styles.body}>This download is free for you!</Text>
                    ) : (
                        <Text style={styles.body}>You don't have enough score. Upload more books to earn score.</Text>
                    )}

                    {!canDownloadFree && (
                        <>
                            <Text style={styles.scoreInfo}>Current Score: <Text style={styles.scoreValue}>{currentScore}</Text></Text>
                            {!canDownloadWithScore && (
                                <Text style={styles.scoreInfo}>Remaining to next download: <Text style={styles.scoreValue}>{remainingToNext} score</Text></Text>
                            )}
                        </>
                    )}


                    <View style={styles.row}>
                        <TouchableOpacity style={styles.buttonSecondary} onPress={onClose}>
                            <Text style={styles.buttonTextSecondary}>Close</Text>
                        </TouchableOpacity>
                        {canDownload ? (
                            <TouchableOpacity style={styles.buttonPrimary} onPress={onDownload}>
                                <Text style={styles.buttonTextPrimary}>Download Now</Text>
                            </TouchableOpacity>
                        ) : (
                            <TouchableOpacity style={styles.buttonPrimary} onPress={onGoUpload}>
                                <Text style={styles.buttonTextPrimary}>Upload a Book</Text>
                            </TouchableOpacity>
                        )}
                    </View>
                </View>
            </View>
        </Modal>
    );
};

const getStyles = (c, mode) => StyleSheet.create({
    overlay: { flex: 1, backgroundColor: mode === 'dark' ? 'rgba(0,0,0,0.75)' : 'rgba(0,0,0,0.45)', justifyContent: 'center', alignItems: 'center' },
    card: { width: '86%', backgroundColor: c.surface, padding: 18, borderRadius: 12, alignItems: 'center', shadowColor: mode === 'dark' ? '#000' : '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: mode === 'dark' ? 0.6 : 0.08, shadowRadius: 12, elevation: 8 },
    title: { fontSize: 18, fontWeight: '700', marginBottom: 8, color: c.text },
    body: { fontSize: 15, color: c.textLight, marginBottom: 12, textAlign: 'center' },
    scoreInfo: { fontSize: 15, color: c.textLight, marginBottom: 4 },
    scoreValue: { fontWeight: '700', color: c.primary },
    row: { flexDirection: 'row', justifyContent: 'space-between', width: '100%', marginTop: 12 },
    buttonPrimary: { backgroundColor: c.primary, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
    buttonTextPrimary: { color: '#fff', fontWeight: '700' },
    buttonSecondary: { borderWidth: 1, borderColor: c.border, paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8 },
    buttonTextSecondary: { color: c.textLight, fontWeight: '600' },
});

export default ExchangeUnlockModal;
