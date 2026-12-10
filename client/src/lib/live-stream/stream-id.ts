/** MongoDB ObjectId string (24 hex chars). */
export function isValidStreamId(id: string | null | undefined): boolean {
    return typeof id === 'string' && /^[a-f\d]{24}$/i.test(id);
}

export function resolveStreamId(stream: {
    _id?: string;
    id?: string;
} | null | undefined, fallback?: string): string | null {
    const candidate = stream?._id ?? stream?.id ?? fallback ?? null;
    if (!candidate) return null;
    const normalized = String(candidate);
    return isValidStreamId(normalized) ? normalized : null;
}
