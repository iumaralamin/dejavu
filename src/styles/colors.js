// Light and Dark theme definitions
export const lightTheme = {
    // Primary Colors
    primary: '#1e88ff',
    primaryLight: '#64b5ff',
    primaryDark: '#1565c0',

    // Secondary Colors
    secondary: '#F59E0B',
    secondaryLight: '#FBBF24',
    secondaryDark: '#D97706',

    // Accent Colors
    accent: '#EC4899',
    success: '#10B981',
    error: '#EF4444',
    warning: '#F59E0B',
    info: '#3B82F6',

    // Neutral Colors
    background: '#F9FAFB',
    surface: '#FFFFFF',
    text: '#1F2937',
    textLight: '#6B7280',
    textLighter: '#9CA3AF',
    border: '#E5E7EB',
    divider: '#F3F4F6',

    // Special Colors
    paper: '#F5F3FF',
    memory: '#DDD6FE',
    nostalgia: '#C4B5FD',
};

export const darkTheme = {
    // Primary Colors
    primary: '#90CAF9',
    primaryLight: '#C3FDFF',
    primaryDark: '#0B57A4',

    // Secondary Colors
    secondary: '#FBBF24',
    secondaryLight: '#FDE68A',
    secondaryDark: '#B45309',

    // Accent Colors
    accent: '#F472B6',
    success: '#34D399',
    error: '#F87171',
    warning: '#FBBF24',
    info: '#60A5FA',

    // Neutral Colors
    background: '#0F172A', // slate-900
    surface: '#111827', // slate-800
    text: '#F9FAFB',
    textLight: '#D1D5DB',
    textLighter: '#9CA3AF',
    border: '#1F2937',
    divider: '#111827',

    // Special Colors
    paper: '#0B1220',
    memory: '#1E293B',
    nostalgia: '#111827',
};

// Exported colors object (mutable so we can update it at runtime)
const colors = { ...lightTheme };
export default colors;

export function applyTheme(mode = 'light') {
    const theme = mode === 'dark' ? darkTheme : lightTheme;
    Object.keys(theme).forEach((k) => {
        colors[k] = theme[k];
    });
}
