import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, TextInput, ActivityIndicator, Alert } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import Button from '../../components/common/Button';
import { logout, getCurrentUser } from '../../firebase/auth';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from 'firebase/auth';

const AccountScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const currentUser = getCurrentUser();

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [changing, setChanging] = useState(false);

    const handleChangePassword = async () => {
        if (!currentUser) return Alert.alert('Not signed in');
        if (!currentPassword || !newPassword || !confirmPassword) return Alert.alert('Validation', 'Please fill all fields');
        if (newPassword.length < 6) return Alert.alert('Validation', 'New password must be at least 6 characters');
        if (newPassword !== confirmPassword) return Alert.alert('Validation', 'Passwords do not match');

        setChanging(true);
        try {
            const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
            await reauthenticateWithCredential(currentUser, credential);
            await updatePassword(currentUser, newPassword);
            Alert.alert('Success', 'Password updated successfully');
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
        } catch (e) {
            console.error('Change password error', e);
            Alert.alert('Error', e.message || 'Failed to change password');
        } finally {
            setChanging(false);
        }
    };

    const handleLogout = async () => {
        Alert.alert('Log Out', 'Are you sure you want to log out?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Log Out', style: 'destructive', onPress: async () => await logout() },
        ]);
    };

    return (
        <SafeAreaView style={[globalStyles.container, styles.safeArea]} edges={['top', 'bottom']}>
            <ScrollView contentContainerStyle={styles.scrollContent}>
                <View style={styles.header}>
                    <Text style={styles.title}>Account</Text>
                </View>

                <View style={styles.changeSection}>
                    <View style={styles.card}>
                        <Text style={styles.inputLabel}>Current password</Text>
                        <TextInput value={currentPassword} onChangeText={setCurrentPassword} secureTextEntry placeholder="Current password" style={styles.input} placeholderTextColor={colors.textLight} />

                        <Text style={[styles.inputLabel, { marginTop: 12 }]}>New password</Text>
                        <TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="New password" style={styles.input} placeholderTextColor={colors.textLight} />

                        <Text style={[styles.inputLabel, { marginTop: 12 }]}>Confirm new password</Text>
                        <TextInput value={confirmPassword} onChangeText={setConfirmPassword} secureTextEntry placeholder="Confirm new password" style={styles.input} placeholderTextColor={colors.textLight} />

                        <TouchableOpacity style={[styles.changeButton, changing && { opacity: 0.6 }]} onPress={handleChangePassword} disabled={changing}>
                            {changing ? <ActivityIndicator color="#fff" /> : <Text style={styles.changeButtonText}>Change password</Text>}
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.logoutSection}>
                    <Button title="Log Out" variant="outline" onPress={handleLogout} textStyle={{ color: colors.error }} style={styles.logoutButton} />
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colors.background },
    scrollContent: { paddingBottom: 24 },
    header: { paddingHorizontal: 16, paddingVertical: 16 },
    title: { fontSize: 20, fontWeight: '700', color: colors.text },
    changeSection: { paddingHorizontal: 16, marginTop: 8 },
    card: { backgroundColor: colors.surface, borderRadius: 12, padding: 12, marginTop: 8 },
    input: { backgroundColor: colors.background, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, color: colors.text, borderWidth: 1, borderColor: colors.border },
    inputLabel: { color: colors.textLight, fontSize: 13, marginBottom: 6 },
    changeButton: { marginTop: 16, backgroundColor: colors.primary, paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
    changeButtonText: { color: '#fff', fontWeight: '700' },
    logoutSection: { paddingHorizontal: 16, marginTop: 24 },
    logoutButton: { borderColor: colors.error },
});

export default AccountScreen;
