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

        const { token, branch } = (payload || {}) as Record<string, unknown>;
        if (
            typeof token !== "string" ||
            token.trim().length < 20 ||
            token.length > 4096 ||
            /\s/.test(token)
        ) {
            return NextResponse.json({ error: "Invalid registration token" }, { status: 400 });
        }

        let validBranch: string | null = null;
        if (branch !== undefined && branch !== null && branch !== "") {
            if (typeof branch !== "string" || !ALLOWED_BRANCH_SET.has(branch)) {
                return NextResponse.json({ error: "Invalid branch" }, { status: 400 });
            }
            validBranch = branch;
        }

        const adminDb = getAdminDb();
        const app = getAdminApp();
        const messaging = admin.messaging(app);

        // Sanitize token for use as document ID in Firestore
        const tokenDocId = token.replace(/[^a-zA-Z0-9-_]/g, "_");
        const tokenRef = adminDb.collection("users").doc(uid).collection("fcm_tokens").doc(tokenDocId);

        // Check for old branch to unsubscribe
        const docSnap = await tokenRef.get();
        if (docSnap.exists) {
            const oldBranch = docSnap.data()?.branch;
            if (typeof oldBranch === "string" && ALLOWED_BRANCH_SET.has(oldBranch) && oldBranch !== validBranch) {
                try {
                    await messaging.unsubscribeFromTopic(token, `branch_${oldBranch}`);
                } catch (err) {
                    console.error("Failed to unsubscribe from old branch topic:", err);
                }
            }
        }

        // Save/Update token in Firestore
        await tokenRef.set({
            token,
            branch: validBranch,
            updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        });

        // Subscribe to global topic
        await messaging.subscribeToTopic(token, "global");

        // Subscribe to branch topic if branch is selected
        if (validBranch) {
            await messaging.subscribeToTopic(token, `branch_${validBranch}`);
        }

        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        console.error("FCM Subscription Error:", error);
        return NextResponse.json({ error: "Failed to subscribe" }, { status: 500 });
    }
}
