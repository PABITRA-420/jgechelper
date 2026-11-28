"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { doc, getDoc } from "firebase/firestore";
import { toast } from "sonner";
import { db } from "@/lib/firebase";
import { useAuth } from "@/context/AuthContext";
import {
    getFCMToken,
    requestNotificationPermission,
    subscribeForegroundMessages,
} from "@/lib/notification-service";
import { getSafeHttpUrl } from "@/lib/utils";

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
                payload.notification?.title || payload.data?.title || "New Announcement";
            const body = payload.notification?.body || payload.data?.body || "";
            const targetLink = resolveSafeClientRoute(payload.data?.link);

            toast.info(title, {
                description: body || undefined,
                duration: 8000,
                action: targetLink
                    ? {
                          label: "View",
                          onClick: () => {
                              if (targetLink.startsWith("/")) {
                                  router.push(targetLink);
                              } else {
                                  window.open(targetLink, "_blank", "noopener,noreferrer");
                              }
                          },
                      }
                    : undefined,
            });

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
                                await fcmReg.showNotification(title, {
                                    body,
                                    icon: "/icon.png",
                                    badge: "/icon.png",
                                    data: targetLink ? { link: targetLink } : {},
                                });
                                return;
                            }
                        }
                        new Notification(title, {
                            body,
                            icon: "/icon.png",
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
