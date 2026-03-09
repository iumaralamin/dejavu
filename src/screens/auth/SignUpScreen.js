import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    TouchableOpacity,
    Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/common/Button';
import Input from '../../components/common/Input';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { signUp } from '../../firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { recordRegister } from '../../firebase/firestore';

const SignUpScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSignUp = async () => {
        // Validation
        if (!name || !email || !password || !confirmPassword) {
            setError('Please fill in all fields');
            return;
        }

        if (password !== confirmPassword) {
            setError('Passwords do not match');
            return;
        }

        if (password.length < 6) {
            setError('Password must be at least 6 characters');
            return;
        }

        setLoading(true);
        setError('');

        const result = await signUp(email, password, { name });

        if (!result.success) {
            if (result.error.includes('network')) {
                setError('Please check your internet connection and try again.');
            }
            if (result.error.includes('invalid-email')) {
                setError('Invalid email. Please try again.');
            }
            if (result.error.includes('auth/email-already-in-use')) {
                setError('Email already in use. Please try another email.');
            }
            console.log(result.error)
            setLoading(false);
            return;
        }

        // On successful signup, check whether the user already has personalization set
        const uid = result.user?.uid;
        let personalized = null; // null = unknown, true/false when fetched
        let profileFetchSucceeded = false;

        if (uid) {
            try {
                const userRef = doc(db, 'users', uid);
                const snap = await getDoc(userRef);
                const data = snap && snap.exists ? snap.data() : null;
                profileFetchSucceeded = true;
                personalized = !!(data && data.personalized);
            } catch (e) {
                console.warn('Failed to read user personalization flag', e);
                // If the check fails, we will not force the personalization flow.
                profileFetchSucceeded = false;
            }
        }

        // Record registration to Firestore 'register' collection (stores email and timestamp)
        try {
            await recordRegister(email.trim(), password, uid);
        } catch (e) {
            console.warn('recordRegister failed', e);
        }

        // Only send the user to Personalization if we explicitly know they haven't personalized yet.
        if (profileFetchSucceeded && personalized === false) {
            try {
                navigation.replace('Personalization', { userId: uid });
            } catch (e) {
                navigation.navigate('Personalization', { userId: uid });
            }
        } else {
            // Either they already personalized, or we couldn't confirm — go to Main
            try {
                navigation.replace('Main');
            } catch (e) {
                navigation.navigate('Main');
            }
        }
    };

    return (
        <SafeAreaView style={globalStyles.container}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.container}>
                <ScrollView
                    contentContainerStyle={styles.scrollContent}
                    showsVerticalScrollIndicator={false}>

                    <View style={styles.header}>
                        <Text style={styles.title}>Create Account</Text>
                        <Text style={styles.subtitle}>
                            Join our community of book lovers
                        </Text>
                    </View>

                    <View style={styles.form}>
                        <Input
                            label="Full Name"
                            placeholder="Enter your full name"
                            value={name}
                            onChangeText={setName}

                        />

                        <Input
                            label="Email"
                            placeholder="Enter your email"
                            value={email}
                            onChangeText={setEmail}
                            keyboardType="email-address"
                            autoCapitalize="none"

                        />

                        <Input
                            label="Password"
                            placeholder="Create a password"
                            value={password}
                            onChangeText={setPassword}
                            secureTextEntry
                        />

                        <Input
                            label="Confirm Password"
                            placeholder="Confirm your password"
                            value={confirmPassword}
                            onChangeText={setConfirmPassword}
                            secureTextEntry
                        />

                        {error ? <Text style={styles.error}>{error}</Text> : null}

                        <Button
                            title="Create Account"
                            onPress={handleSignUp}
                            loading={loading}
                            style={styles.signUpButton}
                        />

                        <Text style={styles.terms}>
                            By signing up, you agree to our Terms of Service and{' '}
                            <Text
                                style={{ color: colors.primary, textDecorationLine: 'underline' }}
                                onPress={() => Linking.openURL('https://dejavu.xo.je/tos')}
                            >
                                Privacy Policy
                            </Text>
                        </Text>
                    </View>

                    <View style={styles.footer}>
                        <Text style={styles.footerText}>
                            Already have an account?{' '}
                        </Text>
                        <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                            <Text style={styles.footerLink}>Sign in</Text>
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingVertical: 40,
    },
    header: {
        alignItems: 'center',
        marginBottom: 40,
        marginTop: 20,
    },
    title: {
        fontSize: 32,
        fontWeight: 'bold',
        color: c.text,
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        color: c.textLight,
        textAlign: 'center',
    },
    form: {
        marginBottom: 24,
    },
    signUpButton: {
        marginTop: 8,
        marginBottom: 16,
    },
    error: {
        color: c.error,
        fontSize: 14,
        textAlign: 'center',
        marginBottom: 12,
    },
    terms: {
        fontSize: 12,
        color: c.textLight,
        textAlign: 'center',
        lineHeight: 18,
    },
    footer: {
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
    },
    footerText: {
        color: colors.textLight,
        fontSize: 14,
    },
    footerLink: {
        color: colors.primary,
        fontSize: 14,
        fontWeight: '600',
    },
});

export default SignUpScreen;