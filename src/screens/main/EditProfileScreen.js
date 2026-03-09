import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Image,
    Alert,
    TextInput,
    ActivityIndicator,
    DeviceEventEmitter,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'react-native-feather';
import * as ImagePicker from 'expo-image-picker';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { getCurrentUser } from '../../firebase/auth';
import { getUserProfile } from '../../firebase/firestore';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';
import { uploadPhotoToCloudinary } from '../../cloudinary/upload';
import { useTheme } from '../../context/ThemeContext';

const EditProfileScreen = ({ navigation }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    const { mode } = useTheme();
    const currentUser = getCurrentUser();
    const [profileData, setProfileData] = useState(null);
    const [displayName, setDisplayName] = useState('');
    const [bio, setBio] = useState('');
    const [photoURL, setPhotoURL] = useState(null);
    const [loading, setLoading] = useState(true);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [saving, setSaving] = useState(false);

    // Hide tab bar while this screen is active (React Navigation v6)
    useEffect(() => {
        const parent = navigation.getParent && navigation.getParent();
        if (parent && parent.setOptions) {
            parent.setOptions({ tabBarStyle: { display: 'none' } });
        }
        return () => {
            if (parent && parent.setOptions) {
                const isDark = mode === 'dark';
                parent.setOptions({
                    tabBarStyle: {
                        backgroundColor: isDark ? '#1A1A1A' : '#FFFFFF',
                        borderTopColor: isDark ? '#2A2A2A' : '#E5E7EB',
                        borderTopWidth: 1,
                        height: 60,
                        paddingBottom: 8,
                        paddingTop: 8,
                    },
                });
            }
        };
    }, [navigation, mode]);

    useEffect(() => {
        const loadProfile = async () => {
            if (!currentUser) {
                setLoading(false);
                return;
            }
            try {
                const profile = await getUserProfile(currentUser.uid);
                setProfileData(profile);
                setDisplayName(profile?.displayName || profile?.name || '');
                setBio(profile?.bio || '');
                setPhotoURL(profile?.photoURL || null);
            } catch (err) {
                console.error('Error loading profile:', err);
            } finally {
                setLoading(false);
            }
        };
        loadProfile();
    }, []);

    const pickAndUploadPhoto = async () => {
        if (!currentUser) {
            Alert.alert('Login required', 'Please log in first');
            return;
        }
        try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
                return Alert.alert('Permission denied', 'Permission to access photos is required.');
            }

            const res = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                quality: 0.7,
                allowsEditing: true,
                aspect: [1, 1],
            });

            if (res.canceled) return;

            const photoUri = res.assets?.[0]?.uri;
            if (!photoUri) {
                return Alert.alert('Error', 'Failed to get photo URI');
            }

            setUploadingPhoto(true);
            const uploadRes = await uploadPhotoToCloudinary(photoUri);

            if (!uploadRes?.success) {
                Alert.alert('Upload failed', uploadRes?.error || 'Could not upload photo');
                return;
            }

            setPhotoURL(uploadRes.url);
            Alert.alert('Success', 'Photo uploaded successfully');
        } catch (e) {
            console.error('Photo upload error:', e);
            Alert.alert('Error', 'Failed to upload photo');
        } finally {
            setUploadingPhoto(false);
        }
    };

    const handleSave = async () => {
        if (!currentUser) return Alert.alert('Login required');
        if (!displayName.trim()) {
            return Alert.alert('Validation', 'Display name cannot be empty');
        }

        setSaving(true);
        try {
            const userRef = doc(db, 'users', currentUser.uid);
            const updateData = {
                displayName: displayName.trim(),
                bio: bio.trim(),
                updatedAt: serverTimestamp(),
            };

            if (photoURL && photoURL !== profileData?.photoURL) {
                updateData.photoURL = photoURL;
            }

            await updateDoc(userRef, updateData);
            try { DeviceEventEmitter.emit('profile:updated'); } catch (e) { /* noop */ }
            Alert.alert('Success', 'Profile updated successfully');
            navigation.goBack();
        } catch (e) {
            console.error('Save profile error', e);
            Alert.alert('Error', 'Failed to save profile');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={[globalStyles.container, styles.safeArea]} edges={['top', 'bottom']}>
                <View style={styles.centerContent}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView
            style={[globalStyles.container, styles.safeArea]}
            edges={['top', 'bottom']}
        >
            {/* Header */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}>
                    <ArrowLeft size={24} color={colors.text} />
                </TouchableOpacity>

                <Text style={styles.headerTitle}>Edit Profile</Text>

                <TouchableOpacity onPress={handleSave} disabled={saving}>
                    <Text style={[styles.saveButton, saving && { opacity: 0.5 }]}>
                        {saving ? 'Saving...' : 'Save'}
                    </Text>
                </TouchableOpacity>
            </View>

            {/* Content */}
            <ScrollView
                style={styles.content}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={{ paddingBottom: 32 }}
            >
                {/* Photo Section */}
                <View style={styles.photoSection}>
                    <View style={styles.photoContainer}>
                        <Image
                            source={photoURL ? { uri: photoURL } : require('../../../assets/images/default.png')}
                            style={styles.photo}
                        />
                        <TouchableOpacity
                            style={styles.changePhotoButton}
                            onPress={pickAndUploadPhoto}
                            disabled={uploadingPhoto}
                        >
                            {uploadingPhoto ? (
                                <ActivityIndicator color="#fff" size={20} />
                            ) : (
                                <Text style={styles.changePhotoText}>Change</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                    <Text style={styles.photoHint}>Tap to change your profile picture</Text>
                </View>

                {/* Display Name */}
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Display Name</Text>
                    <TextInput
                        value={displayName}
                        onChangeText={setDisplayName}
                        placeholder="Your name"
                        placeholderTextColor={colors.textLight}
                        style={styles.input}
                    />
                </View>

                {/* Bio */}
                <View style={styles.section}>
                    <Text style={styles.sectionLabel}>Bio</Text>
                    <TextInput
                        value={bio}
                        onChangeText={setBio}
                        placeholder="Tell others about yourself"
                        placeholderTextColor={colors.textLight}
                        multiline
                        numberOfLines={5}
                        style={[styles.input, styles.bioInput]}
                        textAlignVertical="top"
                    />
                    <Text style={styles.charCount}>{bio.length}/500</Text>
                </View>

                {/* Info */}
                <View style={styles.infoBox}>
                    <Text style={styles.infoTitle}>Profile Info</Text>
                    <View style={styles.infoRow}>
                        <Text style={styles.infoLabel}>Email:</Text>
                        <Text style={styles.infoValue}>{currentUser?.email || 'N/A'}</Text>
                    </View>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: colors.background,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
        backgroundColor: colors.surface,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '700',
        color: colors.text,
    },
    saveButton: {
        fontSize: 16,
        color: colors.primary,
        fontWeight: '600',
    },
    content: {
        flex: 1,
        paddingHorizontal: 16,
        paddingTop: 16,
    },
    centerContent: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    photoSection: {
        alignItems: 'center',
        paddingVertical: 28,
        backgroundColor: colors.surface,
        borderRadius: 12,
        marginBottom: 24,
    },
    photoContainer: {
        position: 'relative',
        marginBottom: 16,
    },
    photo: {
        width: 140,
        height: 140,
        borderRadius: 70,
        backgroundColor: colors.border,
        borderWidth: 2,
        borderColor: colors.primary,
    },
    changePhotoButton: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        backgroundColor: colors.primary,
        width: 48,
        height: 48,
        borderRadius: 24,
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 3,
        borderColor: colors.surface,
        elevation: 5,
    },
    changePhotoText: {
        fontSize: 11,
        fontWeight: '700',
        color: '#fff',
    },
    photoHint: {
        fontSize: 13,
        color: colors.textLight,
        fontWeight: '500',
    },
    section: {
        marginBottom: 20,
    },
    sectionLabel: {
        fontSize: 13,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 10,
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    input: {
        backgroundColor: colors.surface,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 14,
        color: colors.text,
        fontSize: 16,
        borderWidth: 1.5,
        borderColor: colors.border,
    },
    bioInput: {
        minHeight: 120,
        paddingVertical: 12,
    },
    charCount: {
        fontSize: 12,
        color: colors.textLight,
        marginTop: 6,
        textAlign: 'right',
        fontWeight: '500',
    },
    infoBox: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        marginBottom: 32,
        borderLeftWidth: 4,
        borderLeftColor: colors.primary,
    },
    infoTitle: {
        fontSize: 14,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 12,
    },
    infoRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    infoLabel: {
        fontSize: 13,
        color: colors.textLight,
        fontWeight: '500',
    },
    infoValue: {
        fontSize: 13,
        color: colors.text,
        fontWeight: '600',
    },
});

export default EditProfileScreen;
