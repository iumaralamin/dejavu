import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Alert,
    ScrollView,
    DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../../styles/colors';
import { getCurrentUser } from '../../firebase/auth';
import { doc, updateDoc, serverTimestamp, collection, getDocs } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useGlobalStyles } from '../../styles/global';

const PersonalizationScreen = ({ navigation, route }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const userIdFromParams = route?.params?.userId || null;
    const currentUser = getCurrentUser();
    const userId = userIdFromParams || currentUser?.uid;

    const [loading, setLoading] = useState(false);
    const [selected, setSelected] = useState([]);

    // Local fallback categories used until Firestore provides values
    const fallbackCategories = [
        'Fiction',
        'Non-fiction',
        'Romance',
        'Science Fiction',
        'Fantasy',
        'Mystery',
        'History',
        'Biography',
        'Technology',
        'Self-Help',
        'Poetry',
        'Comics',
    ];

    const [categories, setCategories] = useState(fallbackCategories);

    useEffect(() => {
        let mounted = true;
        const loadCategories = async () => {
            try {
                const colRef = collection(db, 'categories');
                const snap = await getDocs(colRef);
                const cats = snap.docs.map(d => {
                    const data = d.data() || {};
                    // Firestore documents use the field `text` for the category label
                    const txt = (data.text || data.name || data.title || data.label || d.id || '').toString().trim();
                    return txt;
                }).filter(Boolean);

                // Deduplicate and sort alphabetically for consistent UI ordering
                const unique = Array.from(new Set(cats)).sort((a, b) => a.localeCompare(b));

                if (mounted && unique && unique.length) {
                    setCategories(unique);
                }
            } catch (e) {
                console.warn('[Personalization] failed to load categories from Firestore', e);
                // keep fallback categories
            }
        };

        loadCategories();

        return () => { mounted = false; };
    }, []);

    const toggleCategory = (c) => {
        setSelected((prev) =>
            prev.includes(c)
                ? prev.filter(x => x !== c)
                : [...prev, c]
        );
    };

    const handleFinish = async () => {
        if (!userId) return Alert.alert('Error', 'No user found');
        if (selected.length < 3) {
            return Alert.alert(
                'Selection required',
                'Please select at least 3 categories to continue.'
            );
        }

        setLoading(true);
        try {
            const userRef = doc(db, 'users', userId);
            await updateDoc(userRef, {
                personalized: true,
                categories: selected,
                updatedAt: serverTimestamp(),
            });
            try { DeviceEventEmitter.emit('profile:updated'); } catch (e) { /* noop */ }
            navigation.replace('Main');
        } catch (e) {
            console.error('Failed to save personalization', e);
            Alert.alert('Error', 'Failed to save your preferences');
        } finally {
            setLoading(false);
        }
    };

    const remaining = Math.max(0, 3 - selected.length);

    return (
        <SafeAreaView style={styles.safe}>
            <ScrollView
                contentContainerStyle={styles.container}
                showsVerticalScrollIndicator={false}
            >
                {/* Header */}
                <View style={styles.header}>
                    <Text style={styles.title}>Personalize your feed</Text>
                    <Text style={styles.subtitle}>
                        Pick at least <Text style={styles.bold}>3 categories</Text> you enjoy.
                        This helps us recommend better books for you.
                    </Text>
                </View>

                {/* Categories */}
                <View style={styles.grid}>
                    {categories.map((c) => {
                        const active = selected.includes(c);
                        return (
                            <TouchableOpacity
                                key={c}
                                style={[
                                    styles.category,
                                    active && styles.categoryActive,
                                ]}
                                onPress={() => toggleCategory(c)}
                                activeOpacity={0.8}
                            >
                                <Text
                                    style={[
                                        styles.categoryText,
                                        active && styles.categoryTextActive,
                                    ]}
                                >
                                    {c}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Footer */}
                <View style={styles.footer}>
                    <Text style={styles.counter}>
                        {selected.length >= 3
                            ? 'You’re good to go!'
                            : `Select ${remaining} more category${remaining > 1 ? 'ies' : ''}`}
                    </Text>

                    <TouchableOpacity
                        style={[
                            styles.button,
                            selected.length < 3 && styles.buttonDisabled,
                        ]}
                        onPress={handleFinish}
                        disabled={loading || selected.length < 3}
                        activeOpacity={0.85}
                    >
                        <Text style={styles.buttonText}>
                            {loading ? 'Saving preferences…' : 'Finish setup'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    safe: {
        flex: 1,
        backgroundColor: c.surface,
    },
    container: {
        padding: 24,
        paddingBottom: 40,
    },

    header: {
        marginBottom: 24,
    },
    title: {
        fontSize: 24,
        fontWeight: '800',
        color: c.text,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 14,
        color: c.textLight,
        lineHeight: 20,
    },
    bold: {
        fontWeight: '700',
        color: c.text,
    },

    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        marginHorizontal: -6,
        marginBottom: 32,
    },
    category: {
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: c.border,
        backgroundColor: '#fff',
        margin: 6,
    },
    categoryActive: {
        backgroundColor: c.primary,
        borderColor: c.primary,
    },
    categoryText: {
        fontSize: 14,
        color: c.text,
        fontWeight: '500',
    },
    categoryTextActive: {
        color: '#fff',
        fontWeight: '700',
    },

    footer: {
        marginTop: 8,
    },
    counter: {
        textAlign: 'center',
        fontSize: 13,
        color: c.textLight,
        marginBottom: 10,
    },

    button: {
        backgroundColor: c.primary,
        paddingVertical: 14,
        borderRadius: 12,
        alignItems: 'center',
    },
    buttonDisabled: {
        backgroundColor: c.border,
    },
    buttonText: {
        color: '#fff',
        fontWeight: '700',
        fontSize: 16,
    },
});

export default PersonalizationScreen;
