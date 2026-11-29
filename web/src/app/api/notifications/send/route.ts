import { NextResponse } from "next/server";
import { getAdminApp, getAdminDb } from "@/lib/firebase-admin";
import { ALLOWED_BRANCH_SET, isSafeNotificationLink, verifyAuthenticatedUser } from "@/lib/api-auth";
import * as admin from "firebase-admin";

function isAllowedTopic(topic: unknown): topic is string {
    if (typeof topic !== "string") return false;
    if (topic === "global") return true;
    if (topic.startsWith("branch_")) {
        return ALLOWED_BRANCH_SET.has(topic.slice(7));
    }
    return false;
}

export async function POST(request: Request) {
    try {
        const authResult = await verifyAuthenticatedUser(request, { requireAdmin: true });
        if (authResult.errorResponse) return authResult.errorResponse;
        const { uid, userData } = authResult.context;

        let bodyPayload: unknown;
        try {
            bodyPayload = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
        }

        const { title, body, topic, topics, link } = (bodyPayload || {}) as Record<string, unknown>;
        if (typeof title !== "string" || typeof body !== "string" || !title.trim() || !body.trim()) {
            return NextResponse.json({ error: "Title and body are required" }, { status: 400 });
        }

        const cleanTitle = title.trim();
        const cleanBody = body.trim();
        if (cleanTitle.length > 200 || cleanBody.length > 1000) {
            return NextResponse.json({ error: "Title or body exceeds allowed length" }, { status: 400 });
        }

        let cleanLink: string | null = null;
        if (link !== undefined && link !== null && link !== "") {
            if (!isSafeNotificationLink(link)) {
                return NextResponse.json({ error: "Invalid notification link" }, { status: 400 });
            }
            cleanLink = link.trim();
        }

        let targetTopics: string[] = [];
        let isBatchTopics = false;
        if (Array.isArray(topics) && topics.length > 0) {
            if (!topics.every(isAllowedTopic)) {
                return NextResponse.json({ error: "Invalid target topic" }, { status: 400 });
            }
            targetTopics = Array.from(new Set(topics));
            isBatchTopics = true;
        } else if (topic !== undefined && topic !== null) {
            if (!isAllowedTopic(topic)) {
                return NextResponse.json({ error: "Invalid target topic" }, { status: 400 });
            }
            targetTopics = [topic];
        } else {
            return NextResponse.json({ error: "Target topic or topics array required" }, { status: 400 });
        }

        const adminDb = getAdminDb();
        const app = getAdminApp();
        const messaging = admin.messaging(app);

        // Keep a record of the sent announcement in Firestore for audit log
        await adminDb.collection("announcements").add({
            title: cleanTitle,
            body: cleanBody,
            topic: !isBatchTopics ? targetTopics[0] : null,
            topics: isBatchTopics ? targetTopics : null,
            link: cleanLink,
            sentBy: uid,
            sentByName: userData?.displayName || "Admin",
            sentAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        // Auto-prune announcements beyond the most recent 15
        try {
            const overflowSnap = await adminDb
                .collection("announcements")
                .orderBy("sentAt", "desc")
                .offset(15)
                .limit(50)
                .get();

            if (!overflowSnap.empty) {
                const batch = adminDb.batch();
                overflowSnap.docs.forEach((doc) => {
                    batch.delete(doc.ref);
                });
                await batch.commit();
            }
        } catch (pruneErr) {
            console.error("FCM Send Announcement Prune Error:", pruneErr);
        }

        // Send data-only Web Push messages so both foreground (onMessage) and
        // background (onBackgroundMessage in SW) render consistently without duplicates
        const sentAtMs = Date.now();
        const fcmData: Record<string, string> = {
            title: cleanTitle,
            body: cleanBody,
            tag: `jgec-${sentAtMs}`,
            sentAt: String(sentAtMs),
            ...(cleanLink ? { link: cleanLink } : {}),
        };

        if (isBatchTopics) {
            const results = await Promise.allSettled(
                targetTopics.map((t) =>
                    messaging.send({
                        data: fcmData,
                        webpush: {
                            headers: {
                                Urgency: "high",
                                TTL: "86400",
                            },
                        },
                        topic: t,
                    })
                )
            );
            const succeeded = results.filter((r) => r.status === "fulfilled").length;
            if (succeeded === 0) {
                console.error("FCM batch send failed for all topics:", results);
                return NextResponse.json({ error: "Failed to deliver notification to target topics" }, { status: 502 });
            }
        } else {
            await messaging.send({
                data: fcmData,
                webpush: {
                    headers: {
                        Urgency: "high",
                        TTL: "86400",
                    },
                },
                topic: targetTopics[0],
            });
        }

        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        console.error("FCM Send Notification Error:", error);
        return NextResponse.json({ error: "Failed to send notification" }, { status: 500 });
    }
}
