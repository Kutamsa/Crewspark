/**
 * /settings — Legacy redirect shim (RSC)
 *
 * This page existed before client/seller settings were split.
 * It now immediately redirects to the appropriate workspace settings page.
 *
 * Role detection uses getServerSession() so we get the same two-tier
 * JWT → DB fallback that seller/layout.tsx and client/layout.tsx use,
 * avoiding the JWT-lag problem on newly-onboarded sellers.
 *
 * In-flight unsaved changes: /settings is now purely a redirect — no
 * form state is ever initialized here, so SaveChangesBar never fires
 * and there is nothing to lose on redirect.
 */

import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { freelanceApi } from "@/lib/freelance-api";
import { COOKIE_ACTIVE_WORKSPACE_MODE } from "@/lib/workspace-mode";

export default async function SettingsRedirectPage() {
    const session = await getServerSession(authOptions);

    if (!session) {
        // Unauthenticated — proxy.ts will catch this, but be explicit
        redirect("/login");
    }

    // Fast-path: check JWT roles first
    const jwtRoles: string[] = (session?.user as any)?.roles ?? [];
    const normalized = jwtRoles.map((r: string) => r.toLowerCase());
    let isSeller = normalized.includes("freelancer") || normalized.includes("seller");
    let hasClient = normalized.includes("client");

    // DB escape hatch: if JWT shows no seller or client role, double-check in case
    // the token hasn't refreshed since a just-completed onboarding.
    if (!isSeller || !hasClient) {
        try {
            const dbRoles = await freelanceApi.getMyRoles();
            const dbNorm = (dbRoles ?? []).map((r: string) => r.toLowerCase());
            if (!isSeller) {
                isSeller = dbNorm.includes("freelancer") || dbNorm.includes("seller");
            }
            if (!hasClient) {
                hasClient = dbNorm.includes("client");
            }
        } catch {
            // If DB check fails, stay with JWT result
        }
    }

    if (isSeller && hasClient) {
        const cookieStore = await cookies();
        const activeMode = cookieStore.get(COOKIE_ACTIVE_WORKSPACE_MODE)?.value;
        if (activeMode === "client") {
            redirect("/client/settings");
        } else if (activeMode === "seller") {
            redirect("/seller/settings");
        }
    }

    redirect(isSeller ? "/seller/settings" : "/client/settings");
}

