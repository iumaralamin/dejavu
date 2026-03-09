// notifier stubbed out — in-app simulated notifications removed
export const subscribeNotifier = (fn) => {
    // no-op: return unsubscribe
    return () => { };
};

export const createNotification = ({ id = `${Date.now()}`, title = '', progress = 0 } = {}) => {
    return {
        update: () => { },
        finish: () => { },
    };
};

export default {
    subscribeNotifier,
    createNotification,
};