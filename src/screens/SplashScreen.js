import React, { useEffect } from 'react';
import { View, Text, Image, StyleSheet, Animated } from 'react-native';
import colors from '../styles/colors';
import { useGlobalStyles } from '../styles/global';
import Constants from 'expo-constants';

const SplashScreen = ({ onDone }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const fade = new Animated.Value(0);

    useEffect(() => {
        Animated.timing(fade, { toValue: 1, duration: 600, useNativeDriver: true }).start();
        const t = setTimeout(() => {
            onDone && onDone();
        }, 5000); // keep splash visible for ~5 seconds
        return () => clearTimeout(t);
    }, []);

    const appName = Constants.expoConfig?.name || 'App';

    return (
        <Animated.View style={[styles.container, { opacity: fade }]}>
            <Image source={require('../../assets/images/display-light.png')} style={styles.logo} />
            <Text style={styles.title}>{appName}</Text>
        </Animated.View>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: { flex: 1, backgroundColor: c.surface, justifyContent: 'center', alignItems: 'center' },
    logo: { width: 180, height: 52, resizeMode: 'contain', marginBottom: 12 },
    title: { color: c.primary, fontSize: 18, fontWeight: '700' },
});

export default SplashScreen;
