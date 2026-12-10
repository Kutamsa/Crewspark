import React from 'react';

const Authlayout: React.FC<{ children: React.ReactNode }> = ({ children }: { children: React.ReactNode }) => {
    return (
        <div className="fixed inset-0 flex w-full h-full bg-white dark:bg-zinc-950 font-inter overflow-hidden">
            {/* ── Left Section: Visual Hero Section (50% on desktop) ── */}
            <div className="hidden lg:flex lg:w-1/2 h-full relative shrink-0 overflow-hidden bg-slate-900 border-r border-slate-200/80 dark:border-zinc-800">
                <img
                    src="/freelance/login-workspace.jpg"
                    className="w-full h-full object-cover object-center select-none"
                    alt="Developer workspace"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-slate-950/15 to-transparent pointer-events-none" />
            </div>

            {/* ── Right Section: Auth Form Container (50% on desktop, 100% on mobile) ── */}
            <div
                className="w-full lg:w-1/2 h-full bg-white dark:bg-zinc-950 relative z-10 overflow-hidden"
                data-lenis-prevent
            >
                {children}
            </div>
        </div>
    );
};

export default Authlayout;
