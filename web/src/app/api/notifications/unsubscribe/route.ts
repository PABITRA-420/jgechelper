import { NextResponse } from "next/server";
import { getAdminApp, getAdminDb } from "@/lib/firebase-admin";
import { ALLOWED_BRANCH_SET, isMaintenanceModeActive, verifyAuthenticatedUser } from "@/lib/api-auth";
import * as admin from "firebase-admin";

export async function POST(request: Request) {
    try {
        const authResult = await verifyAuthenticatedUser(request);
        if (authResult.errorResponse) return authResult.errorResponse;
        const { uid, role } = authResult.context;

        if (role !== "admin" && (await isMaintenanceModeActive())) {
            return NextResponse.json({ error: "Service is currently under maintenance" }, { status: 503 });
        }

        let payload: unknown;
        try {
            payload = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
        }

        const { token } = (payload || {}) as Record<string, unknown>;
        if (
            typeof token !== "string" ||
            token.trim().length < 20 ||
            token.length > 4096 ||
            /\s/.test(token)
        ) {
            return NextResponse.json({ error: "Invalid registration token" }, { status: 400 });
        }

        const adminDb = getAdminDb();
        const app = getAdminApp();
        const messaging = admin.messaging(app);

        // Sanitize token for doc ID lookup
        const tokenDocId = token.replace(/[^a-zA-Z0-9-_]/g, "_");
        const tokenRef = adminDb.collection("users").doc(uid).collection("fcm_tokens").doc(tokenDocId);

        const docSnap = await tokenRef.get();
        if (docSnap.exists) {
            const data = docSnap.data();
            const branch = data?.branch;

            // Unsubscribe from FCM topics
            try {
                await messaging.unsubscribeFromTopic(token, "global");
                if (typeof branch === "string" && ALLOWED_BRANCH_SET.has(branch)) {
                    await messaging.unsubscribeFromTopic(token, `branch_${branch}`);
                }
            } catch (err) {
                console.error("FCM unsubscribeFromTopic failed:", err);
            }

            // Delete token record from Firestore
            await tokenRef.delete();
        }

        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        console.error("FCM Unsubscription Error:", error);
        return NextResponse.json({ error: "Failed to unsubscribe" }, { status: 500 });
    }
}
