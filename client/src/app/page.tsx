import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Navbar from "./freelance-landing/components/Navbar";
import HeroSection from "./freelance-landing/components/HeroSection";
import TrustBar from "./freelance-landing/components/TrustBar";
import PlatformSection from "./freelance-landing/components/PlatformSection";
import CategoriesSection from "./freelance-landing/components/CategoriesSection";
import TopFreelancersSection from "./freelance-landing/components/TopFreelancersSection";
import ForFreelancersSection from "./freelance-landing/components/ForFreelancersSection";
import StepsSection from "./freelance-landing/components/StepsSection";
import TrustFeaturesSection from "./freelance-landing/components/TrustFeaturesSection";
import Footer from "./freelance-landing/components/Footer";

import { cookies } from "next/headers";
import { COOKIE_ACTIVE_WORKSPACE_MODE } from "@/lib/workspace-mode";

export const metadata = {
    title: "CrewSpark Freelance – Match with top talent. Pay only when delivered.",
    description: "Connect with verified freelancers in development, design, writing, and marketing. Pay securely only after work is completed and approved.",
};

export default async function Home() {
    const session = await getServerSession(authOptions);

    if (session) {
        const roles: string[] = (session.user as any)?.roles ?? [];
        const hasFreelancer = roles.some(
            (r: string) => r.toLowerCase() === 'freelancer' || r.toLowerCase() === 'seller'
        ) || (session.user as any)?.role?.toLowerCase() === 'freelancer' || (session.user as any)?.role?.toLowerCase() === 'seller';
        const hasClient = roles.some(
            (r: string) => r.toLowerCase() === 'client'
        ) || (session.user as any)?.role?.toLowerCase() === 'client';

        if (hasFreelancer && hasClient) {
            const cookieStore = await cookies();
            const activeMode = cookieStore.get(COOKIE_ACTIVE_WORKSPACE_MODE)?.value;
            if (activeMode === "client") {
                redirect('/client/marketplace');
            } else if (activeMode === "seller") {
                redirect('/seller/marketplace');
            } else {
                redirect('/seller/marketplace');
            }
        }

        if (hasFreelancer) {
            redirect('/seller/marketplace');
        }
        if (hasClient) {
            redirect('/client/marketplace');
        }
        // Users with no roles (fresh registration, not yet onboarded) are allowed
        // to view the landing page. Onboarding is only enforced when they try to
        // access protected routes (/seller/*, /client/*) via proxy.ts middleware.
    }

    return (
        <div className="fl-page font-plus-jakarta">
            <Navbar />
            <HeroSection />
            <TrustBar />
            <PlatformSection />
            <CategoriesSection />
            <TopFreelancersSection />
            <ForFreelancersSection />
            <StepsSection />
            <TrustFeaturesSection />
            <Footer />
        </div>
    );
}

