import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { prisma } from '@/lib/prisma';

function extractPrismaErrorInfo(err: unknown): {
    message: string;
    code?: string;
    meta?: unknown;
    stack?: string;
} {
    const message = err instanceof Error ? err.message : String(err);
    const stack = err instanceof Error ? err.stack : undefined;
    if (err && typeof err === 'object') {
        const rec = err as Record<string, unknown>;
        return {
            message,
            stack,
            code: typeof rec.code === 'string' ? rec.code : undefined,
            meta: rec.meta,
        };
    }
    return { message, stack };
}

export async function GET() {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Handle case where session exists but user record was deleted (e.g. DB reset)
        let userCount = 0;
        try {
            userCount = await prisma.user.count({ where: { id: session.user.id } });
        } catch (err) {
            console.error("Database connection error during user check:", err);
            return NextResponse.json({ error: "Database error" }, { status: 500 });
        }

        if (userCount === 0) {
            console.log(`User ${session.user.id} not found in DB. Session is invalid.`);
            return NextResponse.json({ error: "Session invalid. User record missing." }, { status: 401 });
        }

        const workspaces = await prisma.workspace.findMany({
            where: {
                members: {
                    some: {
                        userId: session.user.id
                    }
                }
            },
            select: {
                id: true,
                name: true,
                slug: true,
                logoUrl: true,
                branding: true,
                customFieldsDefinition: true,
            },
            orderBy: {
                createdAt: 'asc'
            }
        });

        // Auto-create a default workspace if none exists
        if (workspaces.length === 0) {
            try {
                const userName = session.user.name || "Default";
                const newWorkspace = await prisma.workspace.create({
                    data: {
                        name: `${userName}'s Workspace`,
                        slug: `ws-${Date.now()}`,
                        members: {
                            create: {
                                userId: session.user.id,
                                role: "MEMBER"
                            }
                        }
                    },
                    select: {
                        id: true,
                        name: true,
                        slug: true,
                        logoUrl: true,
                        branding: true,
                        customFieldsDefinition: true,
                    }
                });
                return NextResponse.json({ workspaces: [newWorkspace] });
            } catch (createError: unknown) {
                const errInfo = extractPrismaErrorInfo(createError);
                console.error("[API/WORKSPACES] Failed to auto-create workspace:", {
                    message: errInfo.message,
                    code: errInfo.code
                });
                // Continue to return empty workspaces so UI can show manual creation
                return NextResponse.json({ workspaces: [], error: "Auto-creation failed" });
            }
        }

        return NextResponse.json({ workspaces });
    } catch (error: unknown) {
        const errInfo = extractPrismaErrorInfo(error);
        console.error("[API/WORKSPACES] Detailed error fetching workspaces:", {
            message: errInfo.message,
            code: errInfo.code,
            meta: errInfo.meta,
            stack: errInfo.stack
        });
        
        return NextResponse.json({ 
            error: "فشل تحميل مساحات العمل", 
            details: errInfo.message,
            code: errInfo.code 
        }, { status: 500 });
    }
}

export async function POST(req: Request) {
    try {
        const session = await auth();
        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        // Verify user exists in DB
        const user = await prisma.user.findUnique({
            where: { id: session.user.id }
        });

        if (!user) {
            console.error(`[API/WORKSPACES] User ${session.user.id} not found in database.`);
            return NextResponse.json({ error: "User record missing. Please login again." }, { status: 401 });
        }

        const body = await req.json();
        const { name } = body;

        if (!name || typeof name !== 'string') {
            return NextResponse.json({ error: "Name is required" }, { status: 400 });
        }

        // Generate a base slug
        let baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
        if (!baseSlug) baseSlug = 'ws';

        // Ensure uniqueness
        let slug = baseSlug;
        let counter = 1;
        while (true) {
            try {
                const existing = await prisma.workspace.findUnique({ where: { slug } });
                if (!existing) break;
                slug = `${baseSlug}-${counter}`;
                counter++;
            } catch {
                break; // Let the create call handle the failure if findUnique fails
            }
        }

        const newWorkspace = await prisma.workspace.create({
            data: {
                name,
                slug,
                members: {
                    create: {
                        userId: session.user.id,
                        role: "MEMBER"
                    }
                }
            },
            select: {
                id: true,
                name: true,
                slug: true,
                logoUrl: true,
                branding: true,
                customFieldsDefinition: true,
            }
        });

        return NextResponse.json({ workspace: newWorkspace, success: true });
    } catch (error: unknown) {
        const errInfo = extractPrismaErrorInfo(error);
        console.error("[API/WORKSPACES] Detailed error creating workspace:", {
            message: errInfo.message,
            stack: errInfo.stack,
            code: errInfo.code,
            meta: errInfo.meta
        });
        return NextResponse.json({ 
            error: "فشل إنشاء مساحة العمل", 
            details: errInfo.message,
            code: errInfo.code 
        }, { status: 500 });
    }
}
