import { useEffect } from 'react';
import * as ScreenCapture from 'expo-screen-capture';

/**
 * Hook to prevent screenshots and screen recording at native OS level
 * Uses expo-screen-capture for native Android FLAG_SECURE and iOS restrictions
 * @param {boolean} enabled - Whether to enable screenshot prevention
 */
export const useScreenshotPrevention = (enabled = true) => {
    useEffect(() => {
        const setup = async () => {
            try {
                if (enabled) {
                    await ScreenCapture.preventScreenCaptureAsync();
                    console.log('Screenshot/screen recording prevented (native)');
                } else {
                    await ScreenCapture.allowScreenCaptureAsync();
                    console.log('Screenshot/screen recording allowed');
                }
            } catch (err) {
                console.log('Error managing screen capture:', err);
            }
        };

        setup();

        return () => {
            // Re-enable when component unmounts
            ScreenCapture.allowScreenCaptureAsync().catch(() => { });
        };
    }, [enabled]);
};
