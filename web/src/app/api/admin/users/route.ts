import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import { ROOT_ADMIN_EMAIL, verifyAuthenticatedUser } from "@/lib/api-auth";

function isAuthNotFoundError(err: unknown): boolean {
    return (
        typeof err === "object" &&
        err !== null &&
        "code" in err &&
        (err as { code?: string }).code === "auth/user-not-found"
    );
}

export async function PATCH(request: Request): Promise<NextResponse> {
    try {
        const authResult = await verifyAuthenticatedUser(request, { requireAdmin: true });
        if (authResult.errorResponse) return authResult.errorResponse;
        const { uid: callerUid } = authResult.context;

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
        }

        const { action, userId, status, role } = (body || {}) as Record<string, unknown>;
        if (typeof userId !== "string" || !userId.trim()) {
            return NextResponse.json({ error: "Valid userId is required" }, { status: 400 });
        }
        const targetUid = userId.trim();

        if (targetUid === callerUid) {
            return NextResponse.json({ error: "Cannot modify your own account" }, { status: 400 });
        }

        const adminDb = getAdminDb();
        const adminAuth = getAdminAuth();
        const targetRef = adminDb.collection("users").doc(targetUid);
        const targetSnap = await targetRef.get();

        if (!targetSnap.exists) {
            return NextResponse.json({ error: "User not found" }, { status: 404 });
        }

        const targetData = targetSnap.data();
        if (targetData?.email === ROOT_ADMIN_EMAIL) {
            return NextResponse.json({ error: "Cannot modify root administrator" }, { status: 403 });
        }

        if (action === "setStatus") {
            if (status !== "active" && status !== "banned") {
                return NextResponse.json({ error: "Invalid status value" }, { status: 400 });
            }
            if (targetData?.role === "admin" && status === "banned") {
                return NextResponse.json({ error: "Demote admin before banning" }, { status: 400 });
            }

            try {
                await adminAuth.updateUser(targetUid, { disabled: status === "banned" });
                if (status === "banned") {
                    await adminAuth.revokeRefreshTokens(targetUid);
                }
            } catch (authErr) {
                if (!isAuthNotFoundError(authErr)) {
                    throw authErr;
                }
            }

            await targetRef.update({ status });
            return NextResponse.json({ success: true, status });
        }

        if (action === "setRole") {
            if (role !== "admin" && role !== "user") {
                return NextResponse.json({ error: "Invalid role value" }, { status: 400 });
            }

            await targetRef.update({ role });
            return NextResponse.json({ success: true, role });
        }

        return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
    } catch (error) {
        console.error("Admin user update error:", error);
        return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
    }
}

export async function DELETE(request: Request): Promise<NextResponse> {
    try {
        const authResult = await verifyAuthenticatedUser(request, { requireAdmin: true });
        if (authResult.errorResponse) return authResult.errorResponse;
        const { uid: callerUid } = authResult.context;

        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
        }

        const { userId } = (body || {}) as Record<string, unknown>;
        if (typeof userId !== "string" || !userId.trim()) {
            return NextResponse.json({ error: "Valid userId is required" }, { status: 400 });
        }
        const targetUid = userId.trim();

        if (targetUid === callerUid) {
            return NextResponse.json({ error: "Cannot delete your own account" }, { status: 400 });
        }

        const adminDb = getAdminDb();
        const adminAuth = getAdminAuth();
        const targetRef = adminDb.collection("users").doc(targetUid);
        const targetSnap = await targetRef.get();

        if (targetSnap.exists && targetSnap.data()?.email === ROOT_ADMIN_EMAIL) {
            return NextResponse.json({ error: "Cannot delete root administrator" }, { status: 403 });
        }

        try {
            await adminAuth.deleteUser(targetUid);
        } catch (authErr) {
            if (!isAuthNotFoundError(authErr)) {
                throw authErr;
            }
        }

        // Clean up FCM token subcollection records before deleting user profile
        const tokensSnap = await targetRef.collection("fcm_tokens").limit(500).get();
        if (!tokensSnap.empty) {
            const batch = adminDb.batch();
            tokensSnap.docs.forEach((docSnap) => batch.delete(docSnap.ref));
            await batch.commit();
        }

        await targetRef.delete();
        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Admin user delete error:", error);
        return NextResponse.json({ error: "Failed to delete user" }, { status: 500 });
    }
}
