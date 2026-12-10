/** Resolve stable user id from NextAuth session (host/viewer socket + API). */
export function getSessionUserId(session: { user?: Record<string, unknown> } | null | undefined): string | null {
    if (!session?.user) return null;
    const u = session.user;
    const id =
        (u.id as string) ||
        (u._id as string) ||
        (u.userId as string) ||
        null;
    return id ? String(id) : null;
}
