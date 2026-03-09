import React, { useState, useEffect } from 'react';
import { View, Text, ActivityIndicator, Image, StyleSheet } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { getQuotes } from '../../firebase/firestore';
import colors from '../../styles/colors';
import { useGlobalStyles } from '../../styles/global';
import localQuotes from '../../assets/quotes_backup.json';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { getCurrentUser } from '../../firebase/auth';

const QuotesScreen = ({ navigation, route, onFinish }) => {
    const [randomQuote, setRandomQuote] = useState(null);
    const [loading, setLoading] = useState(true);
    const offline = route?.params?.offline || false;

    const getQuoteText = (q) =>
        (q && (q.text || q.content || q.quote)) || '';

    const getQuoteAuthor = (q) =>
        (q && (q.author || q.source || q.by)) || '';

    const getRandomQuote = (quotesArray) => {
        if (!quotesArray || quotesArray.length === 0) return null;
        const randomIndex = Math.floor(Math.random() * quotesArray.length);
        return quotesArray[randomIndex];
    };

    const isOnline = useNetworkStatus();

    // Fetch once → select one random quote. If offline or fetch fails, use the local backup.
    useEffect(() => {
        const fetchQuote = async () => {
            const forceLocal = offline || isOnline === false;

            // If we explicitly know we are offline or route param requests offline, use the local backup immediately
            if (forceLocal) {
                setRandomQuote(getRandomQuote(localQuotes));
                setLoading(false);
                return;
            }

            try {
                const fetchedQuotes = await getQuotes({ all: true });
                if (fetchedQuotes?.length) {
                    setRandomQuote(getRandomQuote(fetchedQuotes));
                } else {
                    // Fallback to local if server returned nothing
                    setRandomQuote(getRandomQuote(localQuotes));
                }
            } catch (e) {
                console.error('Error fetching quotes (falling back to local):', e);
                setRandomQuote(getRandomQuote(localQuotes));
            } finally {
                setLoading(false);
            }
        };

        fetchQuote();
    }, [isOnline, offline]);

    // Auto-finish startup — only run the timer while this screen is focused
    const isFocused = useIsFocused();

    useEffect(() => {
        const isOffline = offline || isOnline === false;
        let timer = null;

        const startTimer = () => {
            if (!isFocused) return; // only start when visible
            if (timer) clearTimeout(timer);
            const timeoutMs = isOffline ? 3000 : 10000;
            console.log(`[Quotes] startTimer: timeoutMs=${timeoutMs}, focused=${isFocused}, offline=${isOffline}`);
            timer = setTimeout(() => {
                console.log('[Quotes] timer fired - finishing.');
                if (typeof onFinish === 'function') {
                    onFinish();
                } else {
                    navigation.navigate('Auth');
                }
            }, timeoutMs);
        };

        const stopTimer = () => {
            if (timer) {
                clearTimeout(timer);
                timer = null;
                console.log('[Quotes] stopTimer: cleared');
            }
        };

        // Start or restart timer when this screen is focused
        if (isFocused) startTimer();

        const focusUnsub = navigation.addListener('focus', startTimer);
        const blurUnsub = navigation.addListener('blur', stopTimer);

        return () => {
            stopTimer();
            if (typeof focusUnsub === 'function') focusUnsub();
            if (typeof blurUnsub === 'function') blurUnsub();
        };
    }, [navigation, offline, onFinish, isOnline, isFocused]);

    useGlobalStyles();
    const styles = getStyles(colors);

    if (loading) {
        return (
            <View style={styles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primary} />
            </View>
        );
    }

    return (
        <View style={styles.container}>

            <View style={styles.center}>
                {/* LOGO — OUTSIDE CARD */}
                <View style={styles.logoWrap}>
                    <Image source={require('../../../assets/images/display-light.png')} style={styles.logo} />
                </View>

                {/* QUOTE CARD */}
                {randomQuote ? (
                    <View style={styles.widthContainer}>
                        <View style={styles.quoteCard}>
                            <Text style={styles.quoteText}>“{getQuoteText(randomQuote)}”</Text>

                            {getQuoteAuthor(randomQuote) ? (
                                <Text style={styles.authorText}>— {getQuoteAuthor(randomQuote)}</Text>
                            ) : null}
                        </View>
                    </View>
                ) : (
                    <Text style={styles.noQuoteText}>No quote available</Text>
                )}
            </View>
        </View>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: c.background },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 20 },
    logoWrap: { marginBottom: 26, alignItems: 'center' },
    logo: { width: 150, height: 44, resizeMode: 'contain', opacity: 0.9 },
    widthContainer: { width: '88%' },
    quoteCard: { backgroundColor: c.surface, borderRadius: 14, paddingVertical: 28, paddingHorizontal: 26, borderLeftWidth: 4, borderLeftColor: c.primary, elevation: 3 },
    quoteText: { fontSize: 20, color: c.text, marginBottom: 20, fontStyle: 'italic', lineHeight: 30, textAlign: 'center' },
    authorText: { fontSize: 14, color: c.textLight, textAlign: 'right' },
    noQuoteText: { fontSize: 16, color: c.textLight },
});

export default QuotesScreen;
