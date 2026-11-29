// public/firebase-messaging-sw.js
importScripts('https://www.gstatic.com/firebasejs/12.8.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.8.0/firebase-messaging-compat.js');

const firebaseConfig = {
    apiKey: "AIzaSyCX14ch5GE2Jj_peWkDKwvoH6w9846ZIMw",
    authDomain: "jgechelper.firebaseapp.com",
    projectId: "jgechelper",
    storageBucket: "jgechelper.firebasestorage.app",
    messagingSenderId: "313685962455",
    appId: "1:313685962455:web:ef85ed28bb6235ad7fca92"
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
    const notificationTitle =
        payload.notification?.title || payload.data?.title || "JGECHelper Update";
    const notificationBody =
        payload.notification?.body ||
        payload.data?.body ||
        "Check out the latest changes on JGECHelper.";
    const parsedSentAt = Number(payload.data?.sentAt);

    const notificationOptions = {
        body: notificationBody,
        icon: '/icon.png',
        badge: '/notification-badge.png',
        tag: payload.data?.tag || 'jgechelper-announcement',
        renotify: true,
        timestamp: Number.isFinite(parsedSentAt) && parsedSentAt > 0 ? parsedSentAt : Date.now(),
        vibrate: [100, 50, 100],
        actions: [
            { action: 'open', title: 'View Update' },
        ],
        data: payload.data || {},
    };

    return self.registration.showNotification(notificationTitle, notificationOptions);
});

function sanitizeNotificationUrl(rawLink) {
    if (typeof rawLink !== 'string') return '/';
    const trimmed = rawLink.trim();
    if (!trimmed) return '/';
    if (trimmed.startsWith('/')) {
        return trimmed.startsWith('//') ? '/' : trimmed;
    }
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'https:' ? parsed.href : '/';
    } catch {
        return '/';
    }
}

self.addEventListener('notificationclick', (event) => {
    event.notification.close();

    // Extract and sanitize url from payload data
    const urlToOpen = sanitizeNotificationUrl(event.notification.data?.link);
    const resolvedTarget = new URL(urlToOpen, self.location.origin).href;

    event.waitUntil(
        clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
            // Check if there is already a window open with this URL
            for (let i = 0; i < windowClients.length; i++) {
                const client = windowClients[i];
                if (client.url === resolvedTarget && 'focus' in client) {
                    return client.focus();
                }
            }
            // If an app window is open on same origin, focus and navigate it
            for (let i = 0; i < windowClients.length; i++) {
                const client = windowClients[i];
                if (client.url.startsWith(self.location.origin) && 'focus' in client) {
                    if ('navigate' in client && typeof client.navigate === 'function') {
                        return client.navigate(resolvedTarget).then((c) => (c ? c.focus() : undefined));
                    }
                }
            }
            // Otherwise open a new tab/window
            if (clients.openWindow) {
                return clients.openWindow(resolvedTarget);
            }
        })
    );
});
