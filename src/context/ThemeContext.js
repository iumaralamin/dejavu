import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { applyTheme, lightTheme, darkTheme } from '../styles/colors';

const STORAGE_KEY = 'theme_mode';
export const ThemeContext = createContext({
    mode: 'light',
    toggleTheme: () => { },
    setMode: () => { },
});

export const ThemeProvider = ({ children }) => {
    const [mode, setMode] = useState('light');

    useEffect(() => {
        (async () => {
            try {
                const value = await AsyncStorage.getItem(STORAGE_KEY);
                const initial = value || 'light';
                applyTheme(initial);
                setMode(initial);
            } catch (e) {
                // ignore
                applyTheme('light');
            }
        })();
    }, []);

    const toggleTheme = async () => {
        const next = mode === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        setMode(next);
        try {
            await AsyncStorage.setItem(STORAGE_KEY, next);
        } catch (e) {
            // ignore
        }
    };

    const value = { mode, toggleTheme, setMode };
    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => useContext(ThemeContext);

export default ThemeProvider;