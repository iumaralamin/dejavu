import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../../styles/colors';
import { useGlobalStyles } from '../../styles/global';

const WelcomeScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    return (
        <SafeAreaView style={styles.safe}>
            <View style={styles.container}>
                <Image source={require('../../../assets/images/display-light.png')} style={styles.logo} />
                <Text style={styles.title}>dejavu</Text>
                <Text style={styles.subtitle}>Welcome to dejavu, get and share free study materials donated by older students and students like you.</Text>

                <TouchableOpacity
                    style={styles.primary}
                    onPress={() => navigation.navigate('Auth', { screen: 'Login' })}
                    activeOpacity={0.85}
                >
                    <Text style={styles.primaryText}>Sign In</Text>
                </TouchableOpacity>

                <TouchableOpacity
                    style={styles.secondary}
                    onPress={() => navigation.navigate('Auth', { screen: 'SignUp' })}
                    activeOpacity={0.85}
                >
                    <Text style={styles.secondaryText}>Create Account</Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    safe: { flex: 1, backgroundColor: c.surface },
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    logo: { width: 180, height: 44, resizeMode: 'contain', marginBottom: 10 },
    title: { fontSize: 28, fontWeight: '800', color: c.text, marginBottom: 8, textAlign: 'center', textTransform: 'lowercase' },
    subtitle: { fontSize: 16, color: c.textLight, textAlign: 'center', marginBottom: 28 },
    primary: { backgroundColor: c.primary, paddingVertical: 14, paddingHorizontal: 40, borderRadius: 12, marginBottom: 12 },
    primaryText: { color: '#fff', fontWeight: '700', fontSize: 16 },
    secondary: { borderWidth: 1, borderColor: c.primary, paddingVertical: 12, paddingHorizontal: 36, borderRadius: 12 },
    secondaryText: { color: c.primary, fontWeight: '700', fontSize: 16 },
});

export default WelcomeScreen;
