import React, { useState } from 'react';
import {
    View,
    TextInput,
    Text,
    StyleSheet,
    TouchableOpacity,
} from 'react-native';
import { Eye, EyeOff } from 'react-native-feather';
import colors from '../../styles/colors';

const Input = ({
    label,
    placeholder,
    value,
    onChangeText,
    secureTextEntry = false,
    error,
    icon,
    multiline = false,
    numberOfLines = 1,
    ...props
}) => {
    const [showPassword, setShowPassword] = useState(false);
    const [isFocused, setIsFocused] = useState(false);

    return (
        <View style={styles.container}>
            {label && <Text style={styles.label}>{label}</Text>}
            <View style={[
                styles.inputContainer,
                isFocused && styles.focused,
                error && styles.error,
                multiline && styles.multiline,
            ]}>
                {icon && (
                    <View style={styles.icon}>
                        {typeof icon === 'string' ? <Text>{icon}</Text> : icon}
                    </View>
                )}
                <TextInput
                    style={[
                        styles.input,
                        icon && styles.inputWithIcon,
                        multiline && styles.multilineInput,
                    ]}
                    placeholder={placeholder}
                    placeholderTextColor={colors.textLight}
                    value={value}
                    onChangeText={onChangeText}
                    secureTextEntry={secureTextEntry && !showPassword}
                    onFocus={() => setIsFocused(true)}
                    onBlur={() => setIsFocused(false)}
                    multiline={multiline}
                    numberOfLines={multiline ? numberOfLines : 1}
                    textAlignVertical={multiline ? 'top' : 'center'}
                    {...props}
                />
                {secureTextEntry && (
                    <TouchableOpacity
                        style={styles.eyeButton}
                        onPress={() => setShowPassword(!showPassword)}>
                        {showPassword ? (
                            <EyeOff size={20} color={colors.textLight} />
                        ) : (
                            <Eye size={20} color={colors.textLight} />
                        )}
                    </TouchableOpacity>
                )}
            </View>
            {error && <Text style={styles.errorText}>{error}</Text>}
        </View>
    );
};

const styles = StyleSheet.create({
    container: {
        marginBottom: 16,
    },
    label: {
        fontSize: 14,
        fontWeight: '500',
        color: colors.text,
        marginBottom: 8,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: colors.surface,
        borderWidth: 1,
        borderColor: colors.border,
        borderRadius: 12,
        height: 48,
    },
    focused: {
        borderColor: colors.primary,
    },
    error: {
        borderColor: colors.error,
    },
    multiline: {
        height: 'auto',
        minHeight: 100,
        alignItems: 'flex-start',
    },
    icon: {
        paddingLeft: 16,
    },
    input: {
        flex: 1,
        fontSize: 16,
        color: colors.text,
        paddingHorizontal: 16,
        height: '100%',
    },
    inputWithIcon: {
        paddingLeft: 8,
    },
    multilineInput: {
        paddingTop: 12,
        paddingBottom: 12,
        height: 'auto',
    },
    eyeButton: {
        paddingRight: 16,
    },
    errorText: {
        fontSize: 12,
        color: colors.error,
        marginTop: 4,
    },
});

export default Input;