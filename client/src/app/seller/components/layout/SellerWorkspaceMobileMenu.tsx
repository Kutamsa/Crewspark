"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Menu, X, Plus, Search, LogOut } from "lucide-react";
import { signOut } from "next-auth/react";

interface NavItem {
    id: string;
    label: string;
    href: string;
}

const NAV_ITEMS: NavItem[] = [
    { id: "marketplace", label: "Marketplace", href: "/seller/marketplace" },
    { id: "gigs", label: "My Gigs", href: "/seller/gigs" },
    { id: "orders", label: "Orders", href: "/seller/orders" },
    { id: "analytics", label: "Analytics", href: "/seller/analytics" }
];

export default function SellerWorkspaceMobileMenu() {
    const pathname = usePathname();
    const searchParams = useSearchParams();
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState("");
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        setMounted(true);
    }, []);

    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = "hidden";
        } else {
            document.body.style.overflow = "";
        }
        return () => {
            document.body.style.overflow = "";
        };
    }, [isOpen]);

    const getActiveTab = () => {
        if (pathname.startsWith("/seller/gigs")) return "gigs";
        if (pathname.startsWith("/seller/orders")) return "orders";
        if (pathname.startsWith("/seller/analytics")) return "analytics";
        if (pathname.startsWith("/seller/marketplace")) return "marketplace";
        return "";
    };

    const activeTab = getActiveTab();

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (searchQuery.trim()) {
            setIsOpen(false);
            router.push(`/seller/marketplace?q=${encodeURIComponent(searchQuery)}`);
        }
    };

    return (
        <div className="lg:hidden font-plus-jakarta">
            {/* Hamburger Button */}
            <button
                onClick={() => setIsOpen(true)}
                className="p-2 -ml-2 rounded-xl text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 active:scale-95 transition-all flex items-center justify-center w-11 h-11 cursor-pointer"
                aria-label="Menu"
            >
                <Menu size={24} />
            </button>

            {mounted && createPortal(
                <AnimatePresence>
                    {isOpen && (
                        <div className="fixed inset-0 z-[100] flex justify-start font-plus-jakarta">
                            {/* Full-screen Overlay */}
                            <motion.div
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={() => setIsOpen(false)}
                                className="fixed inset-0 bg-slate-900/50 dark:bg-black/70 backdrop-blur-xs z-10 cursor-pointer"
                            />

                            {/* Full-height Off-Canvas Drawer Panel */}
                            <motion.div
                                initial={{ x: "-100%" }}
                                animate={{ x: 0 }}
                                exit={{ x: "-100%" }}
                                transition={{ type: "spring", damping: 25, stiffness: 200 }}
                                className="relative w-80 max-w-[85vw] h-full bg-white dark:bg-zinc-950 border-r border-slate-200 dark:border-zinc-800 z-20 flex flex-col p-6 shadow-2xl overflow-y-auto"
                            >
                                {/* Header */}
                                <div className="flex items-center justify-between mb-6 shrink-0">
                                    <span className="text-sm font-bold text-slate-800 dark:text-zinc-100 tracking-tight">Seller Workspace</span>
                                    <button
                                        onClick={() => setIsOpen(false)}
                                        className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
                                        aria-label="Close Menu"
                                    >
                                        <X size={18} />
                                    </button>
                                </div>

                            {/* Mobile Search Bar */}
                            <form onSubmit={handleSearchSubmit} className="relative mb-6">
                                <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                <input
                                    type="text"
                                    placeholder="Search projects..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full h-10 bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-900 dark:text-zinc-100 rounded-xl pl-9.5 pr-4 text-xs font-medium outline-none focus:bg-white dark:focus:bg-zinc-950 focus:border-indigo-500 transition-all"
                                />
                            </form>

                            {/* Nav Items List */}
                            <div className="flex flex-col gap-1.5 mb-6">
                                {NAV_ITEMS.map((item) => {
                                    const isActive = activeTab === item.id;
                                    return (
                                        <Link
                                            key={item.id}
                                            href={item.href}
                                            onClick={() => setIsOpen(false)}
                                            className={`px-4.5 py-3 rounded-xl text-xs font-semibold tracking-tight transition-all ${isActive
                                                    ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold"
                                                    : "text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-900"
                                                }`}
                                        >
                                            {item.label}
                                        </Link>
                                    );
                                })}

                                <Link
                                    href="/seller/earnings"
                                    onClick={() => setIsOpen(false)}
                                    className={`px-4.5 py-3 rounded-xl text-xs font-semibold tracking-tight transition-all ${
                                        pathname?.startsWith("/seller/earnings")
                                            ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold"
                                            : "text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-900"
                                    }`}
                                >
                                    Earnings &amp; Payouts
                                </Link>

                                <Link
                                    href="/seller/messages"
                                    onClick={() => setIsOpen(false)}
                                    className={`px-4.5 py-3 rounded-xl text-xs font-semibold tracking-tight transition-all ${
                                        pathname?.startsWith("/seller/messages")
                                            ? "bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 font-bold"
                                            : "text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-900"
                                    }`}
                                >
                                    Messages
                                </Link>

                                <div className="h-px bg-slate-100 dark:bg-zinc-800 my-1" />

                                <Link
                                    href="/client/marketplace"
                                    onClick={() => setIsOpen(false)}
                                    className="px-4.5 py-3 rounded-xl text-xs font-semibold tracking-tight transition-all text-blue-600 dark:text-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/30 flex items-center justify-between"
                                >
                                    <span>Switch to Client Workspace</span>
                                    <span>→</span>
                                </Link>
                            </div>

                            {/* Create Gig Button */}
                            <button
                                onClick={() => {
                                    setIsOpen(false);
                                    router.push("/seller/create-gig");
                                }}
                                className="w-full h-10 bg-indigo-600 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-indigo-500/10 hover:bg-indigo-700 transition-all active:scale-95 mb-auto"
                            >
                                <Plus size={15} strokeWidth={2.5} />
                                Create New Gig
                            </button>

                            {/* Footer Log Out */}
                            <div className="border-t border-slate-100 dark:border-zinc-800 pt-4 mt-6">
                                <button
                                    onClick={() => signOut({ callbackUrl: "/login" })}
                                    className="w-full px-4 py-2.5 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-600 dark:hover:text-rose-400 text-xs font-semibold text-slate-500 dark:text-zinc-400 flex items-center gap-2.5 transition-colors cursor-pointer"
                                >
                                    <LogOut size={15} />
                                    Log Out
                                </button>
                            </div>
                            </motion.div>
                        </div>
                    )}
                </AnimatePresence>,
                document.body
            )}
        </div>
    );
}
