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
 * Enforces consistent password strength rules across registration and reset flows.
 * Returns null if valid, or a user-facing validation error string.
 */
export function validatePasswordStrength(password: string): string | null {
    if (password.length < 10) {
        return "Password must be at least 10 characters long.";
    }
    if (!/[A-Z]/.test(password)) {
        return "Password must contain at least one uppercase letter.";
    }
    if (!/[a-z]/.test(password)) {
        return "Password must contain at least one lowercase letter.";
    }
    if (!/[0-9]/.test(password)) {
        return "Password must contain at least one number.";
    }
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
        return "Password must contain at least one special character.";
    }
    return null;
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
