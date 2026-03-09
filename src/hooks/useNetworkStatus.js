import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Detects network connectivity by attempting to fetch from Firebase
 * No external dependencies required
 */
export const useNetworkStatus = () => {
    // unknown at first, assume offline until we can verify connectivity to avoid UI flicker
    const [isOnline, setIsOnline] = useState(null);

    useEffect(() => {
        const checkNetworkStatus = async () => {
            try {
                // Try to fetch the Firebase config to test connectivity
                const response = await fetch('https://www.googleapis.com/identitytoolkit/v3/relyingparty/getProjectConfig?key=AIzaSyDqV8bICa_XwN6Lj5PqJOjMEIL8D0U3XsI', {
                    method: 'POST',
                    timeout: 5000,
                });

                // If we get a response (even error), network is available
                setIsOnline(true);
            } catch (error) {
                // Network error - offline
                console.log('Network offline:', error.message);
                setIsOnline(false);
            }
        };

        // Check network status on mount
        checkNetworkStatus();

        // Check every 30 seconds
        const interval = setInterval(checkNetworkStatus, 30000);

        // Also check when app comes to foreground
        const subscription = AppState.addEventListener('change', (state) => {
            if (state === 'active') {
                checkNetworkStatus();
            }
        });

        return () => {
            clearInterval(interval);
            subscription.remove();
        };
    }, []);

    return isOnline;
};
