import React from 'react';
import { Modal, View, Text, TouchableOpacity, StyleSheet, TouchableWithoutFeedback } from 'react-native';
import colors from '../../styles/colors';
import { useGlobalStyles } from '../../styles/global';

const ActionSheet = ({ visible, title, options = [], onClose }) => {
    useGlobalStyles();
    const styles = getStyles(colors);
    return (
        <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
            <TouchableWithoutFeedback onPress={onClose}>
                <View style={styles.overlay} />
            </TouchableWithoutFeedback>

            <View style={styles.container}>
                {title ? <Text style={styles.title}>{title}</Text> : null}
                {options.map((opt, idx) => (
                    <TouchableOpacity
                        key={idx}
                        style={[styles.option, opt.style === 'destructive' ? styles.destructive : null]}
                        onPress={() => {
                            onClose && onClose();
                            opt.onPress && opt.onPress();
                        }}>
                        <Text style={[styles.optionText, opt.style === 'destructive' ? styles.destructiveText : null]}>{opt.text}</Text>
                    </TouchableOpacity>
                ))}

                <TouchableOpacity style={styles.cancel} onPress={onClose}>
                    <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
            </View>
        </Modal>
    );
};

const getStyles = (c) => StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
    container: {
        backgroundColor: c.surface,
        paddingBottom: 20,
        borderTopLeftRadius: 12,
        borderTopRightRadius: 12,
    },
    title: { fontSize: 16, fontWeight: '700', padding: 16, color: c.text },
    option: { padding: 16, borderTopWidth: 1, borderTopColor: c.border },
    optionText: { fontSize: 16, color: c.primary },
    destructive: { backgroundColor: c.surface },
    destructiveText: { color: '#e53935' },
    cancel: { marginTop: 8, padding: 16, alignItems: 'center' },
    cancelText: { color: c.text, fontWeight: '700' },
});

export default ActionSheet;
