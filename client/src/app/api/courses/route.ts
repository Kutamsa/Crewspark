import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { withCSRFProtection } from '@/lib/csrf';

const BACKEND_URL = process.env.BACKEND_URL || 'http://127.0.0.1:4000';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const session = await getServerSession(authOptions);

        const fetchUrl = `${BACKEND_URL}/api/courses?${searchParams.toString()}`;
        console.log(`[API] Fetching from: ${fetchUrl}`);
        console.log(`[API] Session exists: ${!!session}, Access Token exists: ${!!(session as any)?.accessToken}`);


        const authHeader = request.headers.get('authorization');
        const token = authHeader || `Bearer ${(session as any)?.accessToken}`;

        const response = await fetch(fetchUrl, {
            headers: { 'Authorization': token }
        });

        const data = await response.json();

        if (!response.ok) {
            return NextResponse.json(data, { status: response.status });
        }

        return NextResponse.json({
            success: true,
            ...data
        }); 
    } catch (error: any) {
        console.error('[API] GET /api/courses Error:', {
            message: error.message,
            stack: error.stack,
            backendUrl: BACKEND_URL
        });
        
        return NextResponse.json({
            success: false,
            message: "Unable to reach backend services. Please ensure the backend is running and BACKEND_URL is configured correctly.",
            debug: "INTERNAL_ROUTE_ERROR",
            error: error.message,
            courses: [],
            total: 0,
            pages: 0
        }, { status: 200 }); // Return 200 to prevent Next.js from showing a crash page
    }
}

async function coursesPostHandler(req: NextRequest) {
    try {
        const session = await getServerSession(authOptions);
        const data = await req.json();

        console.log(`[Courses API] Received course submission. Payload size: ${JSON.stringify(data).length} bytes`);

        const response = await fetch(`${BACKEND_URL}/api/courses`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${(session as any)?.accessToken}`
            },
            body: JSON.stringify(data),
        });

        const result = await response.json();

        if (!response.ok) {
            console.error('[Courses API] Backend error:', result);
            return NextResponse.json(result, { status: response.status });
        }

        return NextResponse.json({ success: true, course: result });
    } catch (error: any) {
        console.error('[Courses API] POST Error:', error);
        const status = error.message?.includes('large') ? 413 : 500;
        return NextResponse.json({ success: false, message: error.message }, { status });
    }
}

export const POST = withCSRFProtection(coursesPostHandler);

