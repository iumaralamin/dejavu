import React from 'react';
import { StatusBar, TouchableWithoutFeedback, Keyboard } from 'react-native';
import AppNavigator from './src/navigation/AppNavigator';
import { ThemeProvider, useTheme } from './src/context/ThemeContext';

function AppContent() {
  const { mode } = useTheme();
  return (
    <>
      <StatusBar
        barStyle={mode === 'dark' ? 'light-content' : 'dark-content'}
      // backgroundColor handled by theme via global styles / colors
      />
      <TouchableWithoutFeedback onPress={() => Keyboard.dismiss()} accessible={false}>
        <AppNavigator />
      </TouchableWithoutFeedback>
    </>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AppContent />
    </ThemeProvider>
  );
}