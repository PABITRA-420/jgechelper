/**
 * Shared utility functions for the JGECHelper application.
 */

/**
 * Returns a human-friendly relative time string from a Date object.
 * Example outputs: "Just now", "5m ago", "3h ago", "2d ago", "1w ago", "3mo ago"
 */
export function getRelativeTime(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    const diffWeeks = Math.floor(diffDays / 7);
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths >= 1) return `${diffMonths}mo ago`;
    if (diffWeeks >= 1) return `${diffWeeks}w ago`;
    if (diffDays >= 1) return `${diffDays}d ago`;
    if (diffHours >= 1) return `${diffHours}h ago`;
    if (diffMins >= 1) return `${diffMins}m ago`;
    return "Just now";
}

/**
 * Returns a human-friendly relative time string from a millisecond timestamp.
 * Useful for Firestore `toMillis()` timestamps.
 */
export function getRelativeTimeFromMs(timestampMs: number): string {
    const diffMs = Date.now() - timestampMs;
    const seconds = Math.floor(diffMs / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 60) return "Just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days === 1) return "Yesterday";
    if (days < 7) return `${days}d ago`;
    if (days < 30) return `${Math.floor(days / 7)}w ago`;
    return ""; // fallback: show formatted date only
}

/**
 * Validates that a URL uses an allowed http(s) protocol (rejecting javascript:, data:, etc.).
 * Returns the trimmed safe URL or null if invalid.
 */
export function getSafeHttpUrl(rawUrl?: string | null): string | null {
    if (typeof rawUrl !== "string") return null;
    const trimmed = rawUrl.trim();
    if (!trimmed || /[\r\n\t\0]/.test(trimmed)) return null;
    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === "https:") return parsed.href;
        if (
            parsed.protocol === "http:" &&
            (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
        ) {
            return parsed.href;
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Validates an email address before constructing a mailto: URI.
 */
export function getSafeMailtoHref(rawEmail?: string | null): string | null {
    if (typeof rawEmail !== "string") return null;
    const trimmed = rawEmail.trim();
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed)) return null;
    return `mailto:${trimmed}`;
}

/**
 * Checks whether a URL points to a previewable image format.
 */
export function isImageUrl(url?: string | null): boolean {
    if (!url) return false;
    const lower = url.toLowerCase().split("?")[0];
    return (
        lower.endsWith(".jpg") ||
        lower.endsWith(".jpeg") ||
        lower.endsWith(".png") ||
        lower.endsWith(".webp") ||
        lower.endsWith(".gif")
    );
}

/**
 * Checks whether a URL points to a file previewable in-app (PDF or image).
 */
export function isPreviewableUrl(url?: string | null): boolean {
    if (!url) return false;
    const lower = url.toLowerCase().split("?")[0];
    return lower.endsWith(".pdf") || isImageUrl(url);
}

/**
 * Shared password strength rules used by both validation and UI checklists.
 */
export const PASSWORD_RULES = [
    {
        id: "length",
        label: "At least 10 characters",
        test: (p: string) => p.length >= 10,
        error: "Password must be at least 10 characters long.",
    },
    {
        id: "upper",
        label: "One uppercase letter (A-Z)",
        test: (p: string) => /[A-Z]/.test(p),
        error: "Password must contain at least one uppercase letter.",
    },
    {
        id: "lower",
        label: "One lowercase letter (a-z)",
        test: (p: string) => /[a-z]/.test(p),
        error: "Password must contain at least one lowercase letter.",
    },
    {
        id: "number",
        label: "One number (0-9)",
        test: (p: string) => /[0-9]/.test(p),
        error: "Password must contain at least one number.",
    },
    {
        id: "special",
        label: "One special character (!@#$...)",
        test: (p: string) => /[!@#$%^&*(),.?":{}|<>]/.test(p),
        error: "Password must contain at least one special character.",
    },
] as const;

export function getPasswordRuleChecks(password: string) {
    return PASSWORD_RULES.map((rule) => ({
        id: rule.id,
        label: rule.label,
        met: rule.test(password),
    }));
}

/**
 * Enforces consistent password strength rules across registration and reset flows.
 * Returns null if valid, or a user-facing validation error string.
 */
export function validatePasswordStrength(password: string): string | null {
    const failed = PASSWORD_RULES.find((rule) => !rule.test(password));
    return failed ? failed.error : null;
}

const EXPECTED_AUTH_ERROR_CODES = new Set([
    "auth/invalid-credential",
    "auth/wrong-password",
    "auth/user-not-found",
    "auth/invalid-email",
    "auth/email-already-in-use",
    "auth/email-not-verified",
    "auth/weak-password",
    "auth/too-many-requests",
    "auth/user-disabled",
    "auth/popup-closed-by-user",
    "auth/cancelled-popup-request",
    "auth/expired-action-code",
    "auth/invalid-action-code",
]);

/**
 * Identifies routine user-facing Firebase Auth errors (bad password, closed popup,
 * rate limit, etc.) that are already shown in form alerts so they do not trigger
 * Next.js dev error overlays via console.error.
 */
export function isExpectedAuthError(err: unknown): boolean {
    const code = (err as { code?: unknown } | null)?.code;
    return typeof code === "string" && EXPECTED_AUTH_ERROR_CODES.has(code);
}

let activeScrollLocks = 0;

/**
 * Reference-counted body scroll lock so overlapping modals/drawers never
 * prematurely unlock scrolling when one closes while another remains open.
 */
export function acquireBodyScrollLock(): () => void {
    if (typeof document === "undefined") return () => {};
    if (activeScrollLocks === 0) {
        document.body.style.overflow = "hidden";
    }
    activeScrollLocks += 1;

    let released = false;
    return () => {
        if (released) return;
        released = true;
        activeScrollLocks = Math.max(0, activeScrollLocks - 1);
        if (activeScrollLocks === 0) {
            document.body.style.overflow = "";
        }
    };
}
