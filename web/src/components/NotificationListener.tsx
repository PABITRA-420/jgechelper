"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { ArrowUpRight, Bell, X } from "lucide-react";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import {
    getFCMToken,
    requestNotificationPermission,
    subscribeForegroundMessages,
} from "@/lib/notification-service";
import { getSafeHttpUrl } from "@/lib/utils";

interface ExtendedNotificationOptions extends NotificationOptions {
    renotify?: boolean;
    timestamp?: number;
    vibrate?: number[];
    actions?: Array<{ action: string; title: string; icon?: string }>;
}

function resolveSafeClientRoute(rawLink?: string): string | null {
    if (typeof rawLink !== "string") return null;
    const trimmed = rawLink.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
        return trimmed;
    }
    return getSafeHttpUrl(trimmed);
}

export default function NotificationListener() {
    const { user, role, userBranch } = useAuth();
    const router = useRouter();
    const lastSyncedKeyRef = useRef<string | null>(null);

    // 1. Register foreground FCM listener so notifications show while the app tab is open
    useEffect(() => {
        if (!user || !role) return;

        let active = true;
        let unsubscribe: (() => void) | null = null;

        subscribeForegroundMessages((payload) => {
            if (!active) return;

            const title =
                payload.notification?.title || payload.data?.title || "JGECHelper Update";
            const body = payload.notification?.body || payload.data?.body || "";
            const targetLink = resolveSafeClientRoute(payload.data?.link);
            const tag = payload.data?.tag || "jgechelper-announcement";
            const parsedSentAt = Number(payload.data?.sentAt);
            const timestamp =
                Number.isFinite(parsedSentAt) && parsedSentAt > 0 ? parsedSentAt : Date.now();

            const openTarget = (toastId: string | number) => {
                toast.dismiss(toastId);
                if (!targetLink) return;
                if (targetLink.startsWith("/")) {
                    router.push(targetLink);
                } else {
                    window.open(targetLink, "_blank", "noopener,noreferrer");
                }
            };

            toast.custom(
                (t) => (
                    <div
                        role="status"
                        className="relative w-full max-w-[380px] overflow-hidden rounded-2xl border border-zinc-200/80 bg-white/95 p-4 text-zinc-900 shadow-2xl shadow-blue-500/10 backdrop-blur-xl dark:border-zinc-800/90 dark:bg-zinc-900/95 dark:text-zinc-100"
                    >
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-blue-500 via-indigo-500 to-cyan-400" />
                        <div className="pointer-events-none -right-8 -top-8 absolute h-24 w-24 rounded-full bg-blue-500/10 blur-2xl" />

                        <div className="relative flex items-start gap-3">
                            <div className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-gradient-to-br from-blue-500/15 via-indigo-500/15 to-cyan-500/10 text-blue-600 dark:text-blue-400">
                                <Bell className="h-4 w-4" />
                                <span className="absolute -right-1 -top-1 flex h-2.5 w-2.5">
                                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-blue-500" />
                                </span>
                            </div>

                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1.5">
                                        <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:bg-blue-500/20 dark:text-blue-400">
                                            JGECHelper
                                        </span>
                                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                                            Just now
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => toast.dismiss(t)}
                                        aria-label="Dismiss notification"
                                        className="rounded-lg p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                </div>

                                <p className="mt-1.5 text-sm font-semibold leading-snug text-zinc-900 dark:text-zinc-50">
                                    {title}
                                </p>
                                {body && (
                                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                                        {body}
                                    </p>
                                )}

                                {targetLink && (
                                    <div className="mt-3 flex items-center gap-2">
                                        <button
                                            type="button"
                                            onClick={() => openTarget(t)}
                                            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm transition-all hover:from-blue-500 hover:to-indigo-500 active:scale-[0.98]"
                                        >
                                            <span>View Update</span>
                                            <ArrowUpRight className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                ),
                { id: tag, duration: 8000 }
            );

            // Also show a system notification if browser permission is granted
            if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
                const showSystemNotification = async () => {
                    try {
                        if ("serviceWorker" in navigator) {
                            const regs = await navigator.serviceWorker.getRegistrations();
                            const fcmReg = regs.find((r) =>
                                r.active?.scriptURL.endsWith("/firebase-messaging-sw.js")
                            );
                            if (fcmReg) {
                                const options: ExtendedNotificationOptions = {
                                    body,
                                    icon: "/icon.png",
                                    badge: "/notification-badge.png",
                                    tag,
                                    renotify: true,
                                    timestamp,
                                    vibrate: [100, 50, 100],
                                    actions: [{ action: "open", title: "View Update" }],
                                    data: targetLink ? { link: targetLink } : {},
                                };
                                await fcmReg.showNotification(title, options);
                                return;
                            }
                        }
                        new Notification(title, {
                            body,
                            icon: "/icon.png",
                            badge: "/notification-badge.png",
                            tag,
                        });
                    } catch {
                        // Toast already surfaced in-app; ignore browser notification errors
                    }
                };
                void showSystemNotification();
            }
        }).then((unsub) => {
            if (!active) {
                unsub?.();
                return;
            }
            unsubscribe = unsub;
        }).catch((err) => {
            console.error("Failed to attach foreground notification listener:", err);
        });

        return () => {
            active = false;
            unsubscribe?.();
        };
    }, [user, role, router]);

    // 2. Keep web push enabled & synced by default unless the user manually turned it off (pushEnabled === false)
    useEffect(() => {
        if (!user || !role) {
            lastSyncedKeyRef.current = null;
            return;
        }
        if (typeof window === "undefined" || !("Notification" in window)) {
            return;
        }

        let cancelled = false;
        let removeGestureListener: (() => void) | null = null;

        const registerAndSubscribe = async () => {
            const token = await getFCMToken();
            if (cancelled || !token) return;

            const syncKey = `${user.uid}:${token}:${userBranch || ""}`;
            if (lastSyncedKeyRef.current === syncKey) return;

            const idToken = await user.getIdToken();
            const res = await fetch("/api/notifications/subscribe", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Authorization": `Bearer ${idToken}`,
                },
                body: JSON.stringify({ token, branch: userBranch }),
            });

            if (res.ok && !cancelled) {
                lastSyncedKeyRef.current = syncKey;
            }
        };

        const initDefaultPush = async () => {
            try {
                const userSnap = await getDoc(doc(db, "users", user.uid));
                if (cancelled) return;
                // Enabled by default unless explicitly turned off by the user
                if (userSnap.exists() && userSnap.data()?.pushEnabled === false) return;

                if (Notification.permission === "granted") {
                    await registerAndSubscribe();
                } else if (
                    Notification.permission === "default" &&
                    !sessionStorage.getItem("jgec_push_prompted")
                ) {
                    const onFirstInteraction = async (event: PointerEvent) => {
                        if (event.target instanceof Element && event.target.closest('[role="switch"]')) {
                            return;
                        }
                        window.removeEventListener("pointerdown", onFirstInteraction);
                        removeGestureListener = null;
                        if (cancelled || sessionStorage.getItem("jgec_push_prompted")) return;
                        sessionStorage.setItem("jgec_push_prompted", "1");
                        try {
                            const perm = await requestNotificationPermission();
                            if (perm === "granted" && !cancelled) {
                                await registerAndSubscribe();
                            }
                        } catch {
                            // Ignore browser rejection if prompt dismissed or unsupported
                        }
                    };
                    window.addEventListener("pointerdown", onFirstInteraction);
                    removeGestureListener = () =>
                        window.removeEventListener("pointerdown", onFirstInteraction);
                }
            } catch (err) {
                console.error("Failed to initialize default push subscription:", err);
            }
        };

        void initDefaultPush();

        return () => {
            cancelled = true;
            removeGestureListener?.();
        };
    }, [user, role, userBranch]);

    return null;
}
