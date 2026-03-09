// All device notifications have been removed to fix EventEmitter crash
// These are now no-op stubs

export const initDeviceNotifications = async () => {
    return { granted: false };
};

export const showProgressNotification = async (id, title, progress = 0) => {
    return null;
};

export const finishProgressNotification = async (id) => {
    // no-op
};

export default {
    initDeviceNotifications,
    showProgressNotification,
    finishProgressNotification,
};