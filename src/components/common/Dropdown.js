import React from 'react';
import { Modal, View, TouchableWithoutFeedback, StyleSheet } from 'react-native';
import colors from '../../styles/colors';

// Simple dropdown/modal overlay. Use `menuStyle` to position the menu box (absolute coordinates)
const Dropdown = ({ visible, onClose, children, menuStyle }) => {
    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={styles.overlay} />
            </TouchableWithoutFeedback>
            <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
                <View style={[styles.menu, menuStyle]}>{children}</View>
            </View>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'transparent' },
    menu: {
        position: 'absolute',
        right: 12,
        top: 56,
        backgroundColor: colors.surface,
        borderRadius: 12,
        paddingVertical: 6,
        minWidth: 56,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 8,
    },
});

export default Dropdown;
