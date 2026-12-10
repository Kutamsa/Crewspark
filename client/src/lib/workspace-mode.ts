export type WorkspaceMode = "seller" | "client";

export const COOKIE_ACTIVE_WORKSPACE_MODE = "active_workspace_mode";

/**
 * Get active workspace mode in browser environment.
 * Priority: Cookie -> LocalStorage -> null
 */
export function getActiveWorkspaceMode(): WorkspaceMode | null {
    if (typeof document === "undefined") return null;

    // 1. Read from cookie
    const cookies = document.cookie ? document.cookie.split("; ") : [];
    for (const c of cookies) {
        const [k, v] = c.split("=");
        if (k === COOKIE_ACTIVE_WORKSPACE_MODE && (v === "seller" || v === "client")) {
            return v as WorkspaceMode;
        }
    }

    // 2. Fallback to localStorage
    try {
        const stored = localStorage.getItem(COOKIE_ACTIVE_WORKSPACE_MODE);
        if (stored === "seller" || stored === "client") {
            return stored as WorkspaceMode;
        }
    } catch {
        // LocalStorage access denied or unavailable
    }

    return null;
}

/**
 * Set active workspace mode in browser environment.
 * Writes to both cookie (for Server Components & Middleware) and localStorage.
 */
export function setActiveWorkspaceMode(mode: WorkspaceMode): void {
    if (typeof document === "undefined") return;

    // 1. Write cookie with 1-year expiry, path=/ so middleware & SSR see it
    document.cookie = `${COOKIE_ACTIVE_WORKSPACE_MODE}=${mode}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax`;

    // 2. Write localStorage as backup
    try {
        localStorage.setItem(COOKIE_ACTIVE_WORKSPACE_MODE, mode);
    } catch {
        // LocalStorage access denied or unavailable
    }

    // 3. Dispatch window event for real-time reactivity
    try {
        window.dispatchEvent(new CustomEvent("workspace-mode-change", { detail: mode }));
    } catch {
        // ignore
    }
}
