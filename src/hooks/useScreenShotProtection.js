import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Hook to detect when app goes to background (screenshot/screen record detection)
 * @returns {boolean} - Whether app is in background
 */
export const useScreenShotProtection = () => {
    const [isBackgrounded, setIsBackgrounded] = useState(false);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', handleAppStateChange);

        return () => {
            subscription.remove();
        };
    }, []);

    const handleAppStateChange = (nextAppState) => {
        if (nextAppState.match(/inactive|background/)) {
            // App has gone to background - likely screenshot/screen record attempt
            setIsBackgrounded(true);
            console.log('App went to background - possible screenshot/screen record');
        } else if (nextAppState === 'active') {
            // App has come to foreground
            setIsBackgrounded(false);
            console.log('App came to foreground');
        }
    };

    return isBackgrounded;
};
