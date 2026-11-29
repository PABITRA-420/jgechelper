"use client";

import {
    Calendar,
    AlertCircle,
    ExternalLink,
    Megaphone,
    BookOpen,
    TreePalm,
    FileText,
    ImageIcon,
    Eye,
    Share2,
    Check,
    X,
    ChevronRight,
} from "lucide-react";
import { useState, useEffect, useRef, useMemo, useSyncExternalStore } from "react";
import { toast } from "sonner";
import {
    acquireBodyScrollLock,
    getRelativeTimeFromMs,
    getSafeHttpUrl,
    isImageUrl,
    isPreviewableUrl,
} from "@/lib/utils";

export interface NoticeProps {
    id: number | string;
    title: string;
    date: string;
    category: "General" | "Exam" | "Holiday" | "Urgent";
    description: string;
    attachmentUrl?: string;
    attachmentName?: string;
    createdAt?: number;
}

interface NoticeCardProps {
    notice: NoticeProps;
    isSeen?: boolean;
    isHighlighted?: boolean;
    initialOpen?: boolean;
    onMarkRead?: (id: string) => void;
}

// Category badge color map
const categoryStyles: Record<string, string> = {
    General: "bg-blue-100 text-blue-700 dark:bg-blue-500/20 dark:text-blue-400",
    Exam: "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-400",
    Holiday: "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400",
    Urgent: "bg-red-500 text-white",
};

// Category icon map
const categoryIcons: Record<string, React.ReactNode> = {
    General: <Megaphone className="h-3 w-3" />,
    Exam: <BookOpen className="h-3 w-3" />,
    Holiday: <TreePalm className="h-3 w-3" />,
    Urgent: <AlertCircle className="h-3 w-3" />,
};

function subscribeNoop() {
    return () => {};
}

/** Returns the right icon based on file extension */
function getAttachmentIcon(name?: string) {
    if (!name) return <FileText className="h-4 w-4" />;
    return isImageUrl(name) ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />;
}

export function NoticeCard({
    notice,
    isSeen = false,
    isHighlighted = false,
    initialOpen = false,
    onMarkRead,
}: NoticeCardProps) {
    const isUrgent = notice.category === "Urgent";
    const isClient = useSyncExternalStore(subscribeNoop, () => true, () => false);
    const [mountedAt] = useState<number>(() => Date.now());

    // Reader & inline attachment preview modal state
    const [showModal, setShowModal] = useState(initialOpen);
    const [showAttachmentPreview, setShowAttachmentPreview] = useState(false);
    const [copied, setCopied] = useState(false);

    // Spotlight logic
    const divRef = useRef<HTMLDivElement>(null);
    const [isFocused, setIsFocused] = useState(false);
    const [position, setPosition] = useState({ x: 0, y: 0 });
    const [opacity, setOpacity] = useState(0);

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!divRef.current || isFocused) return;
        const rect = divRef.current.getBoundingClientRect();
        setPosition({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    };

    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    let diff = -1;
    if (notice.createdAt && notice.createdAt > 0) {
        diff = mountedAt - notice.createdAt;
    } else if (notice.date && notice.date !== "Unknown Date") {
        const parsed = new Date(notice.date).getTime();
        if (!Number.isNaN(parsed)) {
            diff = mountedAt - parsed;
        }
    }
    const isNew = isClient && !isSeen && diff >= -86400000 && diff < sevenDaysMs;

    const badgeStyle = categoryStyles[notice.category] || categoryStyles.General;
    const badgeIcon = categoryIcons[notice.category] || categoryIcons.General;

    const relativeTime = useMemo(() => {
        if (notice.createdAt && notice.createdAt > 0) {
            return getRelativeTimeFromMs(notice.createdAt);
        }
        return "";
    }, [notice.createdAt]);

    const safeAttachmentUrl = getSafeHttpUrl(notice.attachmentUrl);
    const canPreviewAttachment = isPreviewableUrl(safeAttachmentUrl);
    const isImageAttachment = isImageUrl(safeAttachmentUrl);

    useEffect(() => {
        if (!showModal) return;
        const releaseLock = acquireBodyScrollLock();
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === "Escape") setShowModal(false);
        };
        window.addEventListener("keydown", handleKeyDown);
        return () => {
            releaseLock();
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [showModal]);

    const openModal = (previewFirst = false) => {
        setShowAttachmentPreview(previewFirst);
        setShowModal(true);
        onMarkRead?.(String(notice.id));
    };

    const handleCopyLink = async () => {
        if (typeof window === "undefined") return;
        const shareUrl = `${window.location.origin}/notices?notice=${encodeURIComponent(String(notice.id))}`;
        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopied(true);
            toast.success("Notice link copied to clipboard!");
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error("Failed to copy link.");
        }
    };

    const shouldShowReadMore = notice.description.length > 110 || notice.description.includes("\n");

    return (
        <>
            <div
                ref={divRef}
                onMouseMove={handleMouseMove}
                onFocus={() => {
                    setIsFocused(true);
                    setOpacity(1);
                }}
                onBlur={() => {
                    setIsFocused(false);
                    setOpacity(0);
                }}
                onMouseEnter={() => setOpacity(1)}
                onMouseLeave={() => setOpacity(0)}
                className={`glass relative overflow-hidden rounded-xl border p-6 transition-all hover:bg-secondary/50 dark:hover:bg-zinc-900/80 hover:-translate-y-1 hover:shadow-xl ${
                    isUrgent
                        ? "border-red-500/50 bg-red-500/5 dark:hover:shadow-red-900/10"
                        : isHighlighted
                        ? "border-blue-500/60 ring-2 ring-blue-500/20 dark:hover:shadow-white/5"
                        : "border-border dark:hover:shadow-white/5"
                }`}
            >
                <div
                    className="pointer-events-none absolute -inset-px z-0 opacity-0 transition duration-300"
                    style={{
                        opacity,
                        willChange: "background",
                        background: `radial-gradient(600px circle at ${position.x}px ${position.y}px, rgba(${isUrgent ? "239, 68, 68" : "59, 130, 246"}, 0.15), transparent 40%)`,
                    }}
                />
                <div className="relative z-10 flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            {/* Category badge with icon and distinct color */}
                            <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}>
                                {badgeIcon}
                                {notice.category}
                            </span>
                            {isNew && (
                                <span className="animate-beat rounded-full bg-red-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white shadow-sm">
                                    New
                                </span>
                            )}
                            <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                <Calendar className="h-3 w-3" />
                                {relativeTime ? (
                                    <span title={notice.date}>{relativeTime}</span>
                                ) : (
                                    notice.date
                                )}
                            </span>
                        </div>

                        <h3 className="text-lg font-semibold leading-tight text-foreground">
                            <button
                                type="button"
                                onClick={() => openModal(false)}
                                className="text-left transition-colors hover:text-blue-600 dark:hover:text-blue-400"
                            >
                                {notice.title}
                            </button>
                        </h3>
                        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
                            {notice.description}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            {shouldShowReadMore ? (
                                <button
                                    type="button"
                                    onClick={() => openModal(false)}
                                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                >
                                    Read full notice
                                    <ChevronRight className="h-3.5 w-3.5" />
                                </button>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => openModal(false)}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                                >
                                    View details
                                    <ChevronRight className="h-3 w-3" />
                                </button>
                            )}
                        </div>

                        {safeAttachmentUrl && (
                            <div className="mt-4 flex flex-wrap items-center gap-2">
                                {canPreviewAttachment && (
                                    <button
                                        type="button"
                                        onClick={() => openModal(true)}
                                        className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-700 transition-colors hover:bg-blue-100 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-400 dark:hover:bg-blue-500/20"
                                    >
                                        <Eye className="h-4 w-4" />
                                        Preview {notice.attachmentName ? notice.attachmentName : "Attachment"}
                                    </button>
                                )}
                                <a
                                    href={safeAttachmentUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => onMarkRead?.(String(notice.id))}
                                    className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-medium text-blue-600 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-blue-400 dark:hover:bg-zinc-800"
                                >
                                    {getAttachmentIcon(notice.attachmentName)}
                                    {canPreviewAttachment ? "Open External" : (notice.attachmentName || "View Attachment")}
                                    <ExternalLink className="h-3 w-3 opacity-50" />
                                </a>
                            </div>
                        )}
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCopyLink}
                            aria-label="Copy link to notice"
                            title="Copy notice link"
                            className="rounded-lg border border-zinc-200/80 bg-white/70 p-2 text-muted-foreground transition-colors hover:bg-zinc-100 hover:text-foreground dark:border-zinc-800 dark:bg-zinc-900/70 dark:hover:bg-zinc-800"
                        >
                            {copied ? (
                                <Check className="h-4 w-4 text-emerald-500" />
                            ) : (
                                <Share2 className="h-4 w-4" />
                            )}
                        </button>
                        {isUrgent && (
                            <div className="text-red-500" aria-label="Urgent notice">
                                <AlertCircle className="h-5 w-5" />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Full Notice Reader & Attachment Preview Modal */}
            {showModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={notice.title}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm animate-in fade-in zoom-in-95 duration-200"
                >
                    <div className="absolute inset-0" onClick={() => setShowModal(false)} />
                    <div
                        className={`relative flex w-full flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 ${
                            showAttachmentPreview && safeAttachmentUrl && canPreviewAttachment
                                ? "h-[90vh] max-w-5xl"
                                : "max-h-[85vh] max-w-2xl"
                        }`}
                    >
                        {/* Header */}
                        <div className="flex items-start justify-between gap-4 border-b border-zinc-200/80 bg-zinc-50/80 px-6 py-4 dark:border-zinc-800/80 dark:bg-zinc-900/80">
                            <div className="min-w-0">
                                <div className="mb-2 flex flex-wrap items-center gap-2">
                                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${badgeStyle}`}>
                                        {badgeIcon}
                                        {notice.category}
                                    </span>
                                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                        <Calendar className="h-3 w-3" />
                                        {notice.date}
                                        {relativeTime ? ` (${relativeTime})` : ""}
                                    </span>
                                </div>
                                <h3 className="text-lg font-bold leading-snug text-foreground sm:text-xl">
                                    {notice.title}
                                </h3>
                            </div>

                            <div className="flex shrink-0 items-center gap-2">
                                <button
                                    type="button"
                                    onClick={handleCopyLink}
                                    aria-label="Copy notice link"
                                    title="Copy notice link"
                                    className="rounded-full border border-zinc-200 bg-white p-2 text-zinc-600 transition-colors hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-white"
                                >
                                    {copied ? (
                                        <Check className="h-4 w-4 text-emerald-500" />
                                    ) : (
                                        <Share2 className="h-4 w-4" />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    aria-label="Close notice dialog"
                                    onClick={() => setShowModal(false)}
                                    className="rounded-full bg-zinc-200/70 p-2 text-zinc-600 transition-colors hover:bg-zinc-200 hover:text-zinc-900 dark:bg-white/5 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white"
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        {/* Body & Attachment */}
                        <div className="flex flex-1 flex-col gap-5 overflow-y-auto p-6">
                            <div className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-700 dark:text-zinc-300 sm:text-base">
                                {notice.description}
                            </div>

                            {safeAttachmentUrl && (
                                <div className="flex flex-1 flex-col gap-3 border-t border-zinc-200/70 pt-4 dark:border-zinc-800/70">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                            {getAttachmentIcon(notice.attachmentName)}
                                            {notice.attachmentName || "Attachment"}
                                        </span>
                                        <div className="flex items-center gap-2">
                                            {canPreviewAttachment && (
                                                <button
                                                    type="button"
                                                    onClick={() => setShowAttachmentPreview((v) => !v)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-700"
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    {showAttachmentPreview ? "Hide Preview" : "Preview Attachment"}
                                                </button>
                                            )}
                                            <a
                                                href={safeAttachmentUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                            >
                                                <span>Open in New Tab</span>
                                                <ExternalLink className="h-3.5 w-3.5" />
                                            </a>
                                        </div>
                                    </div>

                                    {showAttachmentPreview && canPreviewAttachment && (
                                        <div className="min-h-[380px] flex-1 overflow-hidden rounded-xl border border-zinc-200 bg-zinc-900 dark:border-zinc-800">
                                            {isImageAttachment ? (
                                                // eslint-disable-next-line @next/next/no-img-element
                                                <img
                                                    src={safeAttachmentUrl}
                                                    alt={notice.attachmentName || notice.title}
                                                    referrerPolicy="no-referrer"
                                                    className="h-full w-full object-contain"
                                                />
                                            ) : (
                                                <iframe
                                                    src={safeAttachmentUrl}
                                                    referrerPolicy="no-referrer"
                                                    title={notice.attachmentName || notice.title}
                                                    className="h-full min-h-[420px] w-full bg-white"
                                                />
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
