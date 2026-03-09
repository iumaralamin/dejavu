import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, KeyboardAvoidingView, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Input from '../../components/common/Input';
import Button from '../../components/common/Button';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { resetPassword } from '../../firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';

const ForgotPasswordScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const [email, setEmail] = useState('');
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        // prefill with last used email if available
        (async () => {
            try {
                const last = await AsyncStorage.getItem('lastEmail');
                if (last) setEmail(last);
            } catch (e) { }
        })();
    }, []);

    const handleSend = async () => {
        setError('');
        setMessage('');
        if (!email) {
            setError('Please enter your email');
            return;
        }

        setLoading(true);
        const res = await resetPassword(email.trim());
        setLoading(false);

        if (!res.success) {
            setError('Failed to send password reset email. Please try again.');
            return;
        }

        if (res.fake) {
            setMessage('A password reset link has been sent to your email. Please check your inbox.');
        } else {
            setMessage('A password reset link has been sent to your email. Please check your inbox.');
        }
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.container}
            >
                <View style={styles.content}>
                    <Text style={styles.title}>Reset password</Text>
                    <Text style={styles.subtitle}>Enter the email associated with your account and we'll send a reset link.</Text>

                    <Input label="Email" placeholder="Enter your email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />

                    {error ? <Text style={styles.error}>{error}</Text> : null}
                    {message ? <Text style={styles.message}>{message}</Text> : null}

                    <Button title="Send reset link" onPress={handleSend} loading={loading} style={styles.button} />

                    <TouchableOpacity style={styles.back} onPress={() => navigation.navigate('Login')}>
                        <Text style={styles.backText}>Back to Sign In</Text>
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: { flex: 1 },
    content: { flex: 1, justifyContent: 'center', paddingHorizontal: 24 },
    title: { fontSize: 28, fontWeight: '700', color: colors.text, marginBottom: 8 },
    subtitle: { color: colors.textLight, marginBottom: 16 },
    button: { marginTop: 16 },
    error: { color: colors.error, marginTop: 8, textAlign: 'center' },
    message: { color: colors.primary, marginTop: 8, textAlign: 'center' },
    back: { alignItems: 'center', marginTop: 18 },
    backText: { color: colors.primary, fontWeight: '600' },
});

export default ForgotPasswordScreen;