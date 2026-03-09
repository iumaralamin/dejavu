let listeners = new Set();
let isOpen = false;

export const subscribeNotificationOpen = (fn) => {
    listeners.add(fn);
    try { fn(isOpen); } catch (e) { }
    return () => listeners.delete(fn);
};

export const setNotificationOpen = (v) => {
    isOpen = !!v;
    console.log('[notificationBadge] setNotificationOpen ->', isOpen);
    for (const fn of listeners) {
        try { fn(isOpen); } catch (e) { console.error('notificationBadge listener error', e); }
    }
};

export default { subscribeNotificationOpen, setNotificationOpen };