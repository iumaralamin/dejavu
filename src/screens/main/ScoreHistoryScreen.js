import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { getCurrentUser } from '../../firebase/auth';
import { collection, query, where, limit, getDocs } from 'firebase/firestore';
import { db } from '../../firebase/config';

const ScoreHistoryScreen = () => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const [loading, setLoading] = useState(true);
    const [items, setItems] = useState([]);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                const u = getCurrentUser();
                if (!u) return;

                // Gather uploads (as +1 score) and downloads (as -3 score) as history
                const uploadsQ = query(collection(db, 'books'), where('uploaderId', '==', u.uid), limit(50));
                const downloadsQ = query(collection(db, 'downloads'), where('userId', '==', u.uid), limit(50));

                const [upSnap, dlSnap] = await Promise.all([getDocs(uploadsQ), getDocs(downloadsQ)]);

                const uploadItems = upSnap.docs.map(d => ({ id: `u_${d.id}`, type: 'upload', title: d.data().title || 'Uploaded book', date: d.data().createdAt?.toDate?.() || null, delta: 1 }));
                const downloadItems = dlSnap.docs.map(d => ({ id: `d_${d.id}`, type: 'download', title: d.data().title || 'Downloaded book', date: d.data().downloadedAt?.toDate?.() || null, delta: -3 }));

                const merged = [...uploadItems, ...downloadItems].sort((a, b) => {
                    const ta = a.date ? a.date.getTime() : 0;
                    const tb = b.date ? b.date.getTime() : 0;
                    return tb - ta;
                });

                if (mounted) setItems(merged);
            } catch (e) {
                console.error('Failed to load score history', e);
            } finally {
                if (mounted) setLoading(false);
            }
        };
        load();
        return () => (mounted = false);
    }, []);

    if (loading) return (
        <SafeAreaView style={[globalStyles.container, styles.center]}>
            <ActivityIndicator size="large" color={colors.primary} />
        </SafeAreaView>
    );

    return (
        <SafeAreaView style={[globalStyles.container]}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Score History</Text>
                <Text style={styles.headerSubtitle}>View your transactions</Text>
            </View>
            <FlatList
                data={items}
                keyExtractor={i => i.id}
                contentContainerStyle={{ padding: 16 }}
                renderItem={({ item }) => (
                    <View style={styles.row}>
                        <View style={{ flex: 1 }}>
                            <Text style={styles.title}>{item.title}</Text>
                            <Text style={styles.date}>{item.date ? item.date.toLocaleString() : ''}</Text>
                        </View>
                        <Text style={[styles.delta, { color: item.delta > 0 ? colors.success : colors.error }]}>{item.delta > 0 ? `+${item.delta}` : item.delta}</Text>
                    </View>
                )}
                ListEmptyComponent={() => (
                    <View style={styles.empty}><Text style={{ color: colors.textLight }}>No history available</Text></View>
                )}
            />
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 16 },
    headerTitle: { fontSize: 24, fontWeight: '800', color: '#fff', marginBottom: 4 },
    headerSubtitle: { fontSize: 14, color: '#fff', opacity: 0.9 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    row: { backgroundColor: colors.surface, padding: 12, borderRadius: 10, marginBottom: 10, borderWidth: 1, borderColor: colors.border, flexDirection: 'row', alignItems: 'center' },
    title: { fontSize: 15, color: colors.text, fontWeight: '600' },
    date: { color: colors.textLight, marginTop: 4 },
    delta: { fontWeight: '700', marginLeft: 12 },
    empty: { padding: 40, alignItems: 'center' },
});

export default ScoreHistoryScreen;

