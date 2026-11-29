import { useCallback, useSyncExternalStore } from "react";

export interface BookmarkedResource {
    id: string;
    title: string;
    subject: string;
    semester: string;
    type: "Question Paper" | "Notes" | "Routine" | "Others";
    branch?: string;
    branches?: string[];
    date: string;
    downloadURL?: string;
    savedAt: number;
}

const BOOKMARKS_EVENT = "jgec-bookmarks-updated";
const SEEN_NOTICES_EVENT = "jgec-notices-read-updated";

const EMPTY_BOOKMARKS: BookmarkedResource[] = [];
const EMPTY_STRING_SET: ReadonlySet<string> = new Set<string>();

const bookmarksCache = new Map<string, { raw: string | null; value: BookmarkedResource[] }>();
const seenCache = new Map<string, { raw: string | null; value: ReadonlySet<string> }>();

function getBookmarksKey(uid: string): string {
    return `jgec_bookmarks_${uid}`;
}

function getSeenNoticesKey(uid: string): string {
    return `jgec_seen_notices_${uid}`;
}

function subscribeStorageAndEvent(eventName: string, onChange: () => void): () => void {
    if (typeof window === "undefined") return () => {};
    window.addEventListener("storage", onChange);
    window.addEventListener(eventName, onChange);
    return () => {
        window.removeEventListener("storage", onChange);
        window.removeEventListener(eventName, onChange);
    };
}

function readBookmarksSnapshot(uid?: string | null): BookmarkedResource[] {
    if (!uid || typeof window === "undefined") return EMPTY_BOOKMARKS;
    const key = getBookmarksKey(uid);
    try {
        const raw = localStorage.getItem(key);
        const cached = bookmarksCache.get(key);
        if (cached && cached.raw === raw) return cached.value;

        if (!raw) {
            bookmarksCache.set(key, { raw: null, value: EMPTY_BOOKMARKS });
            return EMPTY_BOOKMARKS;
        }
        const parsed = JSON.parse(raw);
        const list: BookmarkedResource[] = Array.isArray(parsed)
            ? parsed.filter(
                  (item): item is BookmarkedResource =>
                      Boolean(item && typeof item.id === "string" && typeof item.title === "string")
              )
            : EMPTY_BOOKMARKS;
        bookmarksCache.set(key, { raw, value: list });
        return list;
    } catch {
        return EMPTY_BOOKMARKS;
    }
}

function writeBookmarks(uid: string, list: BookmarkedResource[]): void {
    if (typeof window === "undefined") return;
    const key = getBookmarksKey(uid);
    try {
        const raw = JSON.stringify(list);
        localStorage.setItem(key, raw);
        bookmarksCache.set(key, { raw, value: list });
        window.dispatchEvent(new CustomEvent(BOOKMARKS_EVENT));
    } catch {
        // Ignore storage quota / restricted context errors
    }
}

/**
 * Reactive per-user resource bookmarks store backed by localStorage.
 */
export function useBookmarks(uid?: string | null) {
    const subscribe = useCallback(
        (onChange: () => void) => subscribeStorageAndEvent(BOOKMARKS_EVENT, onChange),
        []
    );
    const getSnapshot = useCallback(() => readBookmarksSnapshot(uid), [uid]);
    const getServerSnapshot = useCallback(() => EMPTY_BOOKMARKS, []);

    const bookmarks = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    const toggleBookmark = useCallback(
        (item: Omit<BookmarkedResource, "savedAt">): boolean => {
            if (!uid) return false;
            const current = readBookmarksSnapshot(uid);
            const exists = current.some((entry) => entry.id === item.id);
            const next = exists
                ? current.filter((entry) => entry.id !== item.id)
                : [{ ...item, savedAt: Date.now() }, ...current];
            writeBookmarks(uid, next);
            return !exists;
        },
        [uid]
    );

    const isBookmarked = useCallback(
        (resourceId?: string | null) =>
            Boolean(resourceId && bookmarks.some((entry) => entry.id === resourceId)),
        [bookmarks]
    );

    return {
        bookmarks,
        toggleBookmark,
        isBookmarked,
    };
}

function readSeenNoticesSnapshot(uid?: string | null): ReadonlySet<string> {
    if (!uid || typeof window === "undefined") return EMPTY_STRING_SET;
    const key = getSeenNoticesKey(uid);
    try {
        const raw = localStorage.getItem(key);
        const cached = seenCache.get(key);
        if (cached && cached.raw === raw) return cached.value;

        if (!raw) {
            seenCache.set(key, { raw: null, value: EMPTY_STRING_SET });
            return EMPTY_STRING_SET;
        }
        const parsed = JSON.parse(raw);
        const ids = Array.isArray(parsed)
            ? new Set(parsed.filter((id): id is string => typeof id === "string"))
            : EMPTY_STRING_SET;
        seenCache.set(key, { raw, value: ids });
        return ids;
    } catch {
        return EMPTY_STRING_SET;
    }
}

/**
 * Marks the given notice IDs as seen for the signed-in user and notifies listeners.
 */
export function markNoticesAsSeen(uid: string | undefined | null, noticeIds: Array<string | number>): void {
    if (!uid || typeof window === "undefined" || noticeIds.length === 0) return;
    const key = getSeenNoticesKey(uid);
    const existing = readSeenNoticesSnapshot(uid);
    const next = new Set(existing);
    let changed = false;

    for (const rawId of noticeIds) {
        const id = String(rawId);
        if (!next.has(id)) {
            next.add(id);
            changed = true;
        }
    }
    if (!changed) return;

    try {
        // Cap stored IDs to keep localStorage compact over time
        const trimmed = Array.from(next).slice(-300);
        const trimmedSet = new Set(trimmed);
        const raw = JSON.stringify(trimmed);
        localStorage.setItem(key, raw);
        seenCache.set(key, { raw, value: trimmedSet });
        window.dispatchEvent(new CustomEvent(SEEN_NOTICES_EVENT));
    } catch {
        // Ignore storage errors
    }
}

/**
 * Reactive per-user set of already-seen notice IDs.
 */
export function useSeenNoticeIds(uid?: string | null): ReadonlySet<string> {
    const subscribe = useCallback(
        (onChange: () => void) => subscribeStorageAndEvent(SEEN_NOTICES_EVENT, onChange),
        []
    );
    const getSnapshot = useCallback(() => readSeenNoticesSnapshot(uid), [uid]);
    const getServerSnapshot = useCallback(() => EMPTY_STRING_SET, []);

    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
