import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { del } from '@vercel/blob';
import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { verifyAuthenticatedUser } from '@/lib/api-auth';

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png', '.webp']);

function isValidUploadPathname(pathname: string): boolean {
    if (!pathname || pathname.length > 255) return false;
    if (pathname.includes('..') || pathname.includes('\\') || /[\0\r\n]/.test(pathname)) {
        return false;
    }
    const dotIdx = pathname.lastIndexOf('.');
    if (dotIdx === -1) return false;
    const ext = pathname.slice(dotIdx).toLowerCase();
    return ALLOWED_EXTENSIONS.has(ext);
}

function isVercelBlobUrl(rawUrl: string): boolean {
    try {
        const parsed = new URL(rawUrl);
        return (
            parsed.protocol === 'https:' &&
            (parsed.hostname.endsWith('.blob.vercel-storage.com') ||
                parsed.hostname === 'blob.vercel-storage.com')
        );
    } catch {
        return false;
    }
}

export async function POST(request: Request): Promise<NextResponse> {
    let body: HandleUploadBody;
    try {
        body = (await request.json()) as HandleUploadBody;
    } catch {
        return NextResponse.json({ error: 'Invalid upload request' }, { status: 400 });
    }

    try {
        const jsonResponse = await handleUpload({
            body,
            request,
            onBeforeGenerateToken: async (pathname, clientPayload) => {
                const authResult = await verifyAuthenticatedUser(request, {
                    requireAdmin: true,
                    fallbackToken: clientPayload,
                });
                if (authResult.errorResponse) {
                    throw new Error(
                        authResult.errorResponse.status === 403 ? 'Forbidden' : 'Unauthorized'
                    );
                }

                if (!isValidUploadPathname(pathname)) {
                    throw new Error('Invalid file name or extension');
                }

                return {
                    allowedContentTypes: [
                        'application/pdf',
                        'application/msword',
                        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                        'image/jpeg',
                        'image/png',
                        'image/webp',
                    ],
                    addRandomSuffix: true,
                    tokenPayload: JSON.stringify({ uid: authResult.context.uid }),
                    // Limit upload size to 20MB to prevent storage quota abuse
                    maximumSizeInBytes: 20 * 1024 * 1024,
                };
            },
            onUploadCompleted: async () => {
                // Upload completed successfully
            },
        });
        return NextResponse.json(jsonResponse);
    } catch (error: unknown) {
        console.error('Error uploading to Vercel Blob:', error);
        const message = error instanceof Error ? error.message : '';
        if (message === 'Unauthorized') {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }
        if (message === 'Forbidden') {
            return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
        }
        if (message === 'Invalid file name or extension') {
            return NextResponse.json({ error: 'Invalid file name or extension' }, { status: 400 });
        }
        return NextResponse.json({ error: 'Upload failed' }, { status: 400 });
    }
}

export async function DELETE(request: Request): Promise<NextResponse> {
    try {
        let body: unknown;
        try {
            body = await request.json();
        } catch {
            return NextResponse.json({ error: 'Invalid request payload' }, { status: 400 });
        }

        const { url, id, clientPayload } = (body || {}) as Record<string, unknown>;
        const authResult = await verifyAuthenticatedUser(request, {
            requireAdmin: true,
            fallbackToken: typeof clientPayload === 'string' ? clientPayload : null,
        });
        if (authResult.errorResponse) return authResult.errorResponse;

        const targetId = typeof id === 'string' && id.trim() ? id.trim() : null;
        const targetUrl = typeof url === 'string' && url.trim() ? url.trim() : null;

        if (!targetId && !targetUrl) {
            return NextResponse.json({ error: 'Resource id or url is required' }, { status: 400 });
        }

        if (targetId && (targetId.includes('/') || targetId === '.' || targetId === '..')) {
            return NextResponse.json({ error: 'Invalid resource id' }, { status: 400 });
        }

        const adminDb = getAdminDb();

        if (targetId) {
            const docSnap = await adminDb.collection('resources').doc(targetId).get();
            if (docSnap.exists && targetUrl) {
                const storedUrl = docSnap.data()?.downloadURL;
                if (typeof storedUrl === 'string' && storedUrl !== targetUrl) {
                    return NextResponse.json({ error: 'Resource URL mismatch' }, { status: 400 });
                }
            }
        }

        if (targetUrl) {
            let parsed: URL;
            try {
                parsed = new URL(targetUrl);
            } catch {
                return NextResponse.json({ error: 'Invalid file URL' }, { status: 400 });
            }
            if (parsed.protocol !== 'https:') {
                return NextResponse.json({ error: 'Invalid file URL protocol' }, { status: 400 });
            }
            if (isVercelBlobUrl(targetUrl)) {
                await del(targetUrl);
            }
        }

        if (targetId) {
            await adminDb.collection('resources').doc(targetId).delete();
        }

        return NextResponse.json({ success: true });
    } catch (error: unknown) {
        console.error('Error during hard delete:', error);
        return NextResponse.json({ error: 'Failed to delete resource' }, { status: 500 });
    }
}
