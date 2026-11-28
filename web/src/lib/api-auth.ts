import { NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase-admin";
import type { DecodedIdToken } from "firebase-admin/auth";

export const ALLOWED_BRANCHES = ["CSE", "IT", "ECE", "ME", "EE", "CE"] as const;
export const ALLOWED_BRANCH_SET = new Set<string>(ALLOWED_BRANCHES);
export const ROOT_ADMIN_EMAIL = "sarkarpabitra1510@gmail.com";

export interface VerifiedUserContext {
    uid: string;
    token: DecodedIdToken;
    role: string;
    userData: FirebaseFirestore.DocumentData | undefined;
}

/**
 * Extracts a Firebase ID token from the Authorization Bearer header, with an
 * optional fallback token (used by @vercel/blob/client clientPayload).
 */
export function extractBearerToken(request: Request, fallbackToken?: string | null): string | null {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
        const token = authHeader.slice(7).trim();
        if (token) return token;
    }
    if (typeof fallbackToken === "string" && fallbackToken.trim()) {
        return fallbackToken.trim();
    }
    return null;
}

export function isTokenEmailVerified(decodedToken: DecodedIdToken): boolean {
    return (
        decodedToken.email_verified === true ||
        decodedToken.firebase?.sign_in_provider === "google.com"
    );
}

/**
 * Verifies a Firebase ID token (including revocation/disabled status),
 * checks email verification, and blocks banned accounts.
 */
export async function verifyAuthenticatedUser(
    request: Request,
    options: { requireAdmin?: boolean; fallbackToken?: string | null } = {}
): Promise<
    | { context: VerifiedUserContext; errorResponse?: never }
    | { context?: never; errorResponse: NextResponse }
> {
    const idToken = extractBearerToken(request, options.fallbackToken);
    if (!idToken) {
        return { errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }

    let decodedToken: DecodedIdToken;
    try {
        decodedToken = await getAdminAuth().verifyIdToken(idToken, true);
    } catch {
        return { errorResponse: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
    }

    if (!isTokenEmailVerified(decodedToken)) {
        return {
            errorResponse: NextResponse.json({ error: "Forbidden: Email not verified" }, { status: 403 }),
        };
    }

    const adminDb = getAdminDb();
    const userDoc = await adminDb.collection("users").doc(decodedToken.uid).get();
    const userData = userDoc.exists ? userDoc.data() : undefined;

    if (userData?.status === "banned") {
        return {
            errorResponse: NextResponse.json({ error: "Forbidden: Account suspended" }, { status: 403 }),
        };
    }

    const role = typeof userData?.role === "string" ? userData.role : "user";
    if (options.requireAdmin) {
        if (!userDoc.exists || role !== "admin") {
            return {
                errorResponse: NextResponse.json({ error: "Forbidden: Admins only" }, { status: 403 }),
            };
        }
    }

    return {
        context: {
            uid: decodedToken.uid,
            token: decodedToken,
            role,
            userData,
        },
    };
}

/**
 * Checks Firestore settings/general for active maintenance mode so non-admin
 * server endpoints cannot be accessed when maintenance is enabled.
 */
export async function isMaintenanceModeActive(): Promise<boolean> {
    try {
        const settingsSnap = await getAdminDb().collection("settings").doc("general").get();
        if (!settingsSnap.exists) return false;
        const data = settingsSnap.data();
        return (data?.maintenance_mode ?? data?.maintenanceMode) === true;
    } catch (error) {
        console.error("Failed to check maintenance mode state:", error);
        return false;
    }
}

/**
 * Validates that a notification redirect link is either a safe app-relative path
 * or an explicit https:// URL (blocking javascript:, data:, //, etc.).
 */
export function isSafeNotificationLink(link: unknown): link is string {
    if (typeof link !== "string") return false;
    const trimmed = link.trim();
    if (!trimmed || trimmed.length > 2048) return false;
    // Block control characters / whitespace injection
    if (/[\r\n\t\0]/.test(trimmed)) return false;

    if (trimmed.startsWith("/")) {
        // Disallow protocol-relative URLs like //evil.com
        return !trimmed.startsWith("//");
    }

    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === "https:";
    } catch {
        return false;
    }
}
