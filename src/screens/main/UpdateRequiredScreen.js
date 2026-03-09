import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Alert,
    Linking,
    Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';

const UpdateRequiredScreen = ({ route }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    const latestVersion = route?.params?.latestVersion || 'Unknown';
    const currentVersion = route?.params?.currentVersion || 'Unknown';

    React.useEffect(() => {
        console.log('UpdateRequiredScreen - Current Version:', currentVersion);
        console.log('UpdateRequiredScreen - Latest Version:', latestVersion);
    }, [currentVersion, latestVersion]);

    const openUpdateSite = async () => {
        try {
            const url = 'https://dejavubook.xyz';
            await Linking.openURL(url);
        } catch (error) {
            console.error('Error opening update site:', error);
            Alert.alert('Error', 'Could not open the update site. Please visit https://dejavubook.xyz to update dejavu.');
        }
    };

    return (
        <SafeAreaView style={[globalStyles.container, styles.container]}>
            <View style={styles.content}>
                <View style={styles.iconContainer}>
                    <Image source={require('../../../assets/images/display-light.png')} style={styles.logo} />
                </View>

                <Text style={styles.title}>Update Required</Text>

                <Text style={styles.message}>
                    A new version of dejavu is available. Please visit the site to update and continue using the app.
                </Text>

                <View style={styles.versionInfo}>
                    <View style={styles.versionRow}>
                        <Text style={styles.versionLabel}>Current Version:</Text>
                        <Text style={styles.versionValue}>{currentVersion}</Text>
                    </View>
                    <View style={styles.versionRow}>
                        <Text style={styles.versionLabel}>Latest Version:</Text>
                        <Text style={styles.versionValue}>{latestVersion}</Text>
                    </View>
                </View>

                <TouchableOpacity
                    style={styles.updateButton}
                    onPress={openUpdateSite}
                >
                    <Text style={styles.updateButtonText}>Update Now</Text>
                </TouchableOpacity>

                <Text style={styles.footer}>
                    You must update to continue using dejavu.
                </Text>
            </View>
        </SafeAreaView>
    );
};

const getStyles = (c) => StyleSheet.create({
    container: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    content: {
        alignItems: 'center',
        paddingHorizontal: 24,
    },
    iconContainer: {
        marginBottom: 24,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: colors.text,
        marginBottom: 16,
        textAlign: 'center',
    },
    logo: {
        width: 120,
        height: 36,
        resizeMode: 'contain',
    },
    message: {
        fontSize: 16,
        color: colors.textLight,
        textAlign: 'center',
        marginBottom: 32,
        lineHeight: 24,
    },
    versionInfo: {
        backgroundColor: colors.surface,
        borderRadius: 12,
        padding: 16,
        width: '100%',
        marginBottom: 32,
    },
    versionRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        marginBottom: 12,
    },
    versionLabel: {
        fontSize: 14,
        color: colors.textLight,
    },
    versionValue: {
        fontSize: 14,
        fontWeight: '600',
        color: colors.text,
    },
    updateButton: {
        backgroundColor: "#1e88ff",
        paddingHorizontal: 32,
        paddingVertical: 14,
        borderRadius: 8,
        width: '100%',
        alignItems: 'center',
        marginBottom: 24,
    },
    updateButtonText: {
        fontSize: 16,
        fontWeight: '600',
        color: '#fff',
    },
    footer: {
        fontSize: 12,
        color: colors.textLight,
        textAlign: 'center',
    },
});

export default UpdateRequiredScreen;
