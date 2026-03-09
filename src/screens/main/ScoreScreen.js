import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { getCurrentUser } from '../../firebase/auth';
import { getUserProfile } from '../../firebase/firestore';

const ScoreScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const [loading, setLoading] = useState(true);
    const [profile, setProfile] = useState(null);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                const u = getCurrentUser();
                if (!u) return;
                const p = await getUserProfile(u.uid);
                if (mounted) setProfile(p || {});
            } catch (e) {
                console.error('Failed to load profile for score screen', e);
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

    const credits = profile?.downloadCredits || 0;
    const uploads = profile?.booksUploaded || 0;

    return (
        <SafeAreaView style={[globalStyles.container]} edges={["top"]}>
            <View style={styles.header}>
                <Text style={styles.headerTitle}>Score & Rewards</Text>
                <Text style={styles.headerSubtitle}>Track your points and downloads</Text>
            </View>
            <ScrollView contentContainerStyle={styles.container}>
                <Text style={styles.title}>Your Score</Text>

                <View style={styles.card}>
                    <Text style={styles.label}>Current Points</Text>
                    <Text style={styles.value}>{credits}</Text>
                    <Text style={styles.hint}>Uploads: {uploads}</Text>
                </View>

                <View style={styles.card}>
                    <Text style={styles.label}>How to Earn</Text>
                    <Text style={styles.text}>You earn 1 score for every successful book upload. Every 3 scores can be exchanged for 1 download.</Text>
                </View>

                <View style={styles.card}>
                    <Text style={styles.label}>Download Rules</Text>
                    <Text style={styles.text}>• 1 upload = 1 score
                        • 3 scores = 1 download
                        • Uploads and gifted credits are applied to your account</Text>
                </View>

                <TouchableOpacity style={styles.button} onPress={() => navigation.navigate('ScoreHistory')}>
                    <Text style={styles.buttonText}>View Score History</Text>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    header: { backgroundColor: colors.primary, paddingHorizontal: 16, paddingVertical: 16 },
    headerTitle: { fontSize: 24, fontWeight: '800', color: '#fff', marginBottom: 4 },
    headerSubtitle: { fontSize: 14, color: '#fff', opacity: 0.9 },
    container: { padding: 16, paddingBottom: 40 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    title: { fontSize: 20, fontWeight: '700', color: colors.text, marginBottom: 12 },
    card: { backgroundColor: colors.surface, padding: 12, borderRadius: 10, marginBottom: 12, borderWidth: 1, borderColor: colors.border },
    label: { fontSize: 14, color: colors.textLight, marginBottom: 6 },
    value: { fontSize: 28, fontWeight: '800', color: colors.primary },
    hint: { marginTop: 8, color: colors.textLight },
    text: { color: colors.text, lineHeight: 20 },
    button: { marginTop: 8, backgroundColor: colors.primary, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
    buttonText: { color: '#fff', fontWeight: '700' },
});

export default ScoreScreen;
