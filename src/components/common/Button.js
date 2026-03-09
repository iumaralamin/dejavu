import React from 'react';
import {
    TouchableOpacity,
    Text,
    StyleSheet,
    ActivityIndicator,
} from 'react-native';
import colors from '../../styles/colors';
import { globalStyles, useGlobalStyles } from '../../styles/global';

const Button = ({
    title,
    onPress,
    variant = 'primary',
    loading = false,
    disabled = false,
    style,
    textStyle,
    icon,
}) => {
    // theme re-render hook
    useGlobalStyles();
    const styles = getStyles(colors);
    const getButtonStyle = () => {
        switch (variant) {
            case 'primary': return styles.primary;
            case 'secondary': return styles.secondary;
            case 'outline': return styles.outline;
            default: return styles.primary;
        }
    };

    const getTextStyle = () => {
        switch (variant) {
            case 'primary': return styles.primaryText;
            case 'secondary': return styles.secondaryText;
            case 'outline': return styles.outlineText;
            default: return styles.primaryText;
        }
    };

    return (
        <TouchableOpacity
            style={[
                globalStyles.button,
                getButtonStyle(),
                disabled && styles.disabled,
                style,
            ]}
            onPress={onPress}
            disabled={disabled || loading}
            activeOpacity={0.8}>
            {loading ? (
                <ActivityIndicator
                    color={variant === 'outline' ? colors.primary : '#FFFFFF'}
                />
            ) : (
                <>
                    {icon && icon}
                    <Text style={[styles.text, getTextStyle(), textStyle]}>
                        {title}
                    </Text>
                </>
            )}
        </TouchableOpacity>
    );
};

const getStyles = (c) => StyleSheet.create({
    primary: {
        backgroundColor: c.primary,
    },
    secondary: {
        backgroundColor: c.secondary,
    },
    outline: {
        backgroundColor: 'transparent',
        borderWidth: 2,
        borderColor: c.primary,
    },
    disabled: {
        opacity: 0.5,
    },
    text: {
        fontSize: 16,
        fontWeight: '600',
    },
    primaryText: {
        color: '#FFFFFF',
    },
    secondaryText: {
        color: '#FFFFFF',
    },
    outlineText: {
        color: c.primary,
    },
});

export default Button;