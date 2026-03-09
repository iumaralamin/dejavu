import { useContext } from 'react';
import { ThemeContext } from '../context/ThemeContext';
import colors from './colors';

// Dynamic global styles: getters read from current `colors` so they reflect theme changes.
export const globalStyles = {
  // Layout
  get container() {
    return { flex: 1, backgroundColor: colors.background };
  },
  get screenContainer() {
    return { flex: 1, paddingHorizontal: 16 };
  },
  get contentContainer() {
    return { flex: 1, paddingHorizontal: 16 };
  },

  // Typography
  get title() {
    return { fontSize: 28, fontWeight: 'bold', color: colors.text, marginBottom: 8 };
  },
  get subtitle() {
    return { fontSize: 16, color: colors.textLight, lineHeight: 24 };
  },
  get body() {
    return { fontSize: 16, color: colors.text, lineHeight: 24 };
  },
  get caption() {
    return { fontSize: 14, color: colors.textLight };
  },
  get small() {
    return { fontSize: 12, color: colors.textLighter };
  },

  // Spacing
  mb4: { marginBottom: 4 },
  mb8: { marginBottom: 8 },
  mb12: { marginBottom: 12 },
  mb16: { marginBottom: 16 },
  mb24: { marginBottom: 24 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mt24: { marginTop: 24 },
  p16: { padding: 16 },
  pv8: { paddingVertical: 8 },
  ph16: { paddingHorizontal: 16 },

  // Flex
  row: { flexDirection: 'row', alignItems: 'center' },
  center: { justifyContent: 'center', alignItems: 'center' },
  spaceBetween: { justifyContent: 'space-between' },

  // Cards & Shadows
  get card() {
    return {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
      shadowRadius: 8,
      elevation: 2,
    };
  },

  // Buttons
  get button() {
    return { height: 48, borderRadius: 12, justifyContent: 'center', alignItems: 'center' };
  },
  get buttonPrimary() {
    return { backgroundColor: colors.primary };
  },
  get buttonSecondary() {
    return { backgroundColor: colors.secondary };
  },
  get buttonOutline() {
    return { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.primary };
  },

  // Inputs
  get inputContainer() {
    return {
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      borderRadius: 12,
      paddingHorizontal: 16,
      height: 48,
    };
  },
  get input() {
    return { fontSize: 16, color: colors.text };
  },
};

// Hook for components that want to re-render when theme changes (consume ThemeContext)
export function useGlobalStyles() {
  // reading the context's value ensures components re-render when theme (mode) changes
  useContext(ThemeContext);
  return globalStyles;
}