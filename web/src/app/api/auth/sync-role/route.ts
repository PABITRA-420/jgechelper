import { NextResponse } from "next/server";
import * as admin from "firebase-admin";
import { getAdminDb } from "@/lib/firebase-admin";
import { ROOT_ADMIN_EMAIL, verifyAuthenticatedUser } from "@/lib/api-auth";

function getInitialAdminEmails(): Set<string> {
    const raw = process.env.ADMIN_EMAIL || process.env.NEXT_PUBLIC_ADMIN_EMAIL || "";
    const emails = raw
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter(Boolean);
    emails.push(ROOT_ADMIN_EMAIL.toLowerCase());
    return new Set(emails);
}

export async function POST(request: Request): Promise<NextResponse> {
    try {
        const authResult = await verifyAuthenticatedUser(request);
        if (authResult.errorResponse) return authResult.errorResponse;
        const { uid, token } = authResult.context;

        let requestedName: string | null = null;
        try {
            const body = (await request.json()) as Record<string, unknown>;
            if (typeof body?.displayName === "string" && body.displayName.trim()) {
                requestedName = body.displayName.trim().slice(0, 100);
            }
        } catch {
            // Optional JSON body
        }

        const adminDb = getAdminDb();
        const userRef = adminDb.collection("users").doc(uid);
        const existingSnap = await userRef.get();

        if (existingSnap.exists) {
            const existingRole = existingSnap.data()?.role;
            return NextResponse.json({
                role: existingRole === "admin" ? "admin" : "user",
            });
        }

        const emailLower = (token.email || "").toLowerCase();
        const initialRole = emailLower && getInitialAdminEmails().has(emailLower) ? "admin" : "user";

        const fallbackName = token.email ? token.email.split("@")[0] : "User";
        const displayName =
            (typeof token.name === "string" && token.name.trim()) ||
            requestedName ||
            fallbackName;

        const newUserData: Record<string, unknown> = {
            uid,
            email: token.email || null,
            role: initialRole,
            displayName,
            pushEnabled: true,
            createdAt: admin.firestore.FieldValue.serverTimestamp(),
            lastLogin: admin.firestore.FieldValue.serverTimestamp(),
        };

        if (typeof token.picture === "string" && token.picture) {
            newUserData.photoURL = token.picture;
        }

        await userRef.set(newUserData, { merge: true });
        return NextResponse.json({ role: initialRole });
    } catch (error) {
        console.error("Error syncing user profile:", error);
        return NextResponse.json({ error: "Failed to initialize profile" }, { status: 500 });
    }
}
