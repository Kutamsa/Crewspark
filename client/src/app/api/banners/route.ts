import { NextRequest, NextResponse } from 'next/server';
import { withCSRFProtection } from '@/lib/csrf';

const BACKEND_URL = (process.env.BACKEND_URL || 'http://127.0.0.1:4000').replace(/\/$/, '');

async function bannerHandler(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const targetPage = searchParams.get('targetPage');
        const adType = searchParams.get('adType');

        let url = `${BACKEND_URL}/api/banners?t=${Date.now()}`;
        if (targetPage) url += `&targetPage=${encodeURIComponent(targetPage)}`;
        if (adType) url += `&adType=${encodeURIComponent(adType)}`;

        const response = await fetch(url, {
            next: { revalidate: 0 }, // Don't cache for dynamic banners
        });

        if (!response.ok) {
            // Backend may not have the banners module yet — return empty array
            // so the frontend falls back to DEFAULT_BANNERS without any error.
            console.warn(`[Banners API] Backend returned ${response.status} — falling back to empty list`);
            return NextResponse.json([]);
        }

        const data = await response.json();
        console.log(`[Banners API] Returning ${Array.isArray(data) ? data.length : 'not an array'} banners`);
        return NextResponse.json({
            ...(typeof data === 'object' ? data : { data }),
            debug: "INTERNAL_BANNERS_HIT"
        });
    } catch (error: any) {
        console.error('[Banners API] GET Error:', error);
        return NextResponse.json({
            success: false,
            message: "Failed to fetch banners from backend",
            debug: "INTERNAL_BANNERS_ERROR",
            banners: []
        }, { status: 200 });
    }
}

export const GET = withCSRFProtection(bannerHandler);

async function forwardRequest(request: NextRequest) {
    const url = new URL(request.url);
    const backendPath = url.pathname.replace('/api', '/api'); // e.g. /api/banners -> /api/banners
    const targetUrl = `${BACKEND_URL}${backendPath}${url.search}`;
    
    try {
        const body = request.method !== 'GET' ? await request.text() : undefined;
        const headers = new Headers(request.headers);
        headers.delete('host'); // Let fetch set the host
        
        const response = await fetch(targetUrl, {
            method: request.method,
            headers,
            body
        });
        
        const data = await response.text();
        let parsedData = data;
        try { parsedData = JSON.parse(data); } catch (e) {}
        
        return NextResponse.json(parsedData, { status: response.status });
    } catch (error) {
        console.error(`[Banners Proxy] ${request.method} Error:`, error);
        return NextResponse.json({ success: false, message: "Proxy error" }, { status: 500 });
    }
}

export const POST = withCSRFProtection(forwardRequest);
export const PUT = withCSRFProtection(forwardRequest);
export const DELETE = withCSRFProtection(forwardRequest);
