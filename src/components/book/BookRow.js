import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { MoreVertical } from 'react-native-feather';
import colors from '../../styles/colors';
import { useGlobalStyles } from '../../styles/global';

const BookRow = ({ book, onOpen, onOptions, local }) => {
    useGlobalStyles();
    const styles = getStyles(colors);

    return (
        <View style={styles.row}>
            <TouchableOpacity
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}
                onPress={() => onOpen && onOpen(book)}
                onLongPress={() => onOptions && onOptions(book)}>
                <Image source={{ uri: book.cover || 'https://via.placeholder.com/100x100' }} style={styles.cover} />
                <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>{book.title}</Text>
                    <Text numberOfLines={1} style={[styles.subtitle, { color: colors.text }]}>{book.author || (local ? 'Downloaded' : '')}</Text>
                </View>
            </TouchableOpacity>
            {onOptions && (
                <TouchableOpacity style={styles.optionsButton} onPress={() => onOptions(book)}>
                    <MoreVertical width={20} height={20} color={colors.text} />
                </TouchableOpacity>
            )}
        </View>
    );
};

const getStyles = (c) => StyleSheet.create({
    row: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: c.divider,
        backgroundColor: c.surface,
        marginBottom: 6,
        borderRadius: 8,
        paddingHorizontal: 8,
    },
    cover: { width: 64, height: 64, borderRadius: 6, marginRight: 12, backgroundColor: c.divider },
    title: { color: c.text, fontSize: 16, fontWeight: '700' },
    subtitle: { color: c.text, fontSize: 13, marginTop: 2 },
    optionsButton: { padding: 8 },
});

export default BookRow;
