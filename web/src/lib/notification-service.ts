import { getToken, onMessage, type MessagePayload, type Unsubscribe } from "firebase/messaging";
import { getClientMessaging } from "./firebase-messaging";

const VAPID_KEY = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;

export async function requestNotificationPermission(): Promise<NotificationPermission> {
    if (typeof window === "undefined" || !("Notification" in window)) {
        throw new Error("Notifications not supported in this browser.");
    }

    const permission = await Notification.requestPermission();
    return permission;
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | undefined> {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
        return undefined;
    }

    await navigator.serviceWorker.register("/firebase-messaging-sw.js");
    // Wait until the service worker is active before calling getToken()
    const readyRegistration = await navigator.serviceWorker.ready;
    return readyRegistration;
}

export async function getFCMToken(): Promise<string | null> {
    if (!VAPID_KEY) {
        console.error("Missing NEXT_PUBLIC_FIREBASE_VAPID_KEY for FCM.");
        return null;
    }

    const messaging = await getClientMessaging();
    if (!messaging) return null;

    try {
        const registration = await getActiveServiceWorkerRegistration();
        const token = await getToken(messaging, {
            vapidKey: VAPID_KEY,
            serviceWorkerRegistration: registration,
        });
        return token || null;
    } catch (error) {
        console.error("Failed to get FCM token:", error);
        return null;
    }
}

export async function subscribeForegroundMessages(
    callback: (payload: MessagePayload) => void
): Promise<Unsubscribe | null> {
    const messaging = await getClientMessaging();
    if (!messaging) return null;
    return onMessage(messaging, callback);
}
