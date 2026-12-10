"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { 
    Sparkles, 
    ArrowLeft, 
    CheckCircle2, 
    Lock, 
    CreditCard, 
    Users, 
    Clock, 
    ChevronRight,
    PlayCircle,
    BookOpen,
    ShieldCheck
} from "lucide-react";
import Image from "next/image";
import { motion } from "framer-motion";
import { toast } from "sonner";
import apiClient from "@/lib/api-client";
import { Button } from "@/components/ui/button";
import { ShimmerBlock } from "@/components/ui/ShimmerBlock";
import { format } from "date-fns";
import { cn } from "@/lib/utils";

export default function OfferDetailsPage() {
    const { offerId } = useParams();
    const router = useRouter();
    const [offer, setOffer] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [claiming, setClaiming] = useState(false);

    useEffect(() => {
        const fetchOffer = async () => {
            try {
                const res = await apiClient.get(`/offers/${offerId}`);
                setOffer(res.data);
            } catch (error) {
                toast.error("Failed to load offer details");
                router.push("/dashboard/courses");
            } finally {
                setLoading(false);
            }
        };

        if (offerId) fetchOffer();
    }, [offerId, router]);

    const handleClaim = async () => {
        setClaiming(true);
        try {
            const res = await apiClient.post(`/offers/claim/${offerId}`);
            if (res.data?._id) {
                router.push(`/dashboard/checkout/${res.data._id}`);
            }
        } catch (error: any) {
            toast.error(error.response?.data?.message || "Something went wrong. Please try again.");
        } finally {
            setClaiming(false);
        }
    };

    if (loading) {
        return (
            <div className="w-full min-h-screen bg-white p-8 space-y-8">
                <ShimmerBlock className="h-10 w-32 rounded-lg mb-8" />
                <div className="w-full space-y-12">
                    <ShimmerBlock className="h-64 w-full rounded-2xl" />
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        <div className="lg:col-span-2 space-y-4">
                            <ShimmerBlock className="h-10 w-3/4 rounded-lg" />
                            <ShimmerBlock className="h-40 w-full rounded-lg" />
                        </div>
                        <ShimmerBlock className="h-80 w-full rounded-lg" />
                    </div>
                </div>
            </div>
        );
    }

    if (!offer) return null;

    const expiryDate = offer.expiryDate ? new Date(offer.expiryDate) : null;
    const isExpired = !!(expiryDate && expiryDate < new Date());

    return (
        <div className="w-full min-h-screen bg-[#FDFDFE] flex flex-col items-center relative overflow-hidden">
            {/* Background Decorative Blobs */}
            <div className="absolute top-[-10%] left-[-5%] w-[40%] h-[40%] bg-blue-100/30 blur-[120px] rounded-full -z-1" />
            <div className="absolute bottom-[-10%] right-[-5%] w-[40%] h-[40%] bg-indigo-100/30 blur-[120px] rounded-full -z-1" />

            <main className="w-full flex-1 flex flex-col px-6 md:px-12 lg:px-20 py-8 relative z-10">
                {/* Modern Hero with Glassmorphism */}
                <div className="w-full relative rounded-[2.5rem] overflow-hidden border border-white/40 shadow-2xl shadow-blue-500/5 bg-white/40 backdrop-blur-3xl">
                    <div className="absolute inset-x-0 bottom-0 h-px bg-linear-to-r from-transparent via-blue-200/50 to-transparent" />
                    
                    <div className="w-full px-8 py-12 md:py-20 flex flex-col md:flex-row gap-12 items-center justify-between">
                        <div className="max-w-2xl space-y-6">
                            <button 
                                onClick={() => router.back()}
                                className="group flex items-center gap-2 text-slate-400 hover:text-blue-600 transition-all font-semibold text-[10px] mb-4 uppercase tracking-[0.2em]"
                            >
                                <ArrowLeft size={14} className="transition-transform group-hover:-translate-x-1" />
                                <span>Back to Catalog</span>
                            </button>
                            
                            <div className="space-y-4">
                                <div className="inline-flex items-center gap-2 px-3 py-1 bg-blue-600 shadow-lg shadow-blue-500/20 rounded-full">
                                    <Sparkles className="size-3 text-white" />
                                    <span className="text-[9px] font-black uppercase tracking-wider text-white">Exclusive Offer</span>
                                </div>
                                <h1 className="text-4xl md:text-6xl font-bold text-slate-900 tracking-tight leading-[1.1]">
                                    {offer.name}
                                </h1>
                                <p className="text-lg text-slate-500 max-w-lg leading-relaxed font-medium">
                                    {offer.description}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-8 pt-4">
                                <div className="flex items-center gap-2.5 text-slate-600 text-xs font-bold uppercase tracking-widest">
                                    <div className="p-1.5 bg-blue-100 rounded-lg"><Lock size={14} className="text-blue-600" /></div>
                                    Secure Access
                                </div>
                                <div className="flex items-center gap-2.5 text-slate-600 text-xs font-bold uppercase tracking-widest">
                                    <div className="p-1.5 bg-indigo-100 rounded-lg"><Users size={14} className="text-indigo-600" /></div>
                                    Community
                                </div>
                            </div>
                        </div>

                        {/* Price Unit - Glassy Dark */}
                        <motion.div 
                            initial={{ x: 20, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            className="relative p-10 md:p-14 rounded-[3rem] bg-slate-900/95 backdrop-blur-xl shadow-3xl shadow-slate-900/20"
                        >
                            <div className="absolute inset-0 bg-linear-to-tr from-blue-500/10 to-transparent pointer-events-none" />
                            <div className="space-y-6 text-center relative z-10">
                                <div className="text-[10px] font-bold text-blue-400 uppercase tracking-[0.3em] opacity-80">Special Enrollment Fee</div>
                                <div className="flex items-baseline justify-center gap-2 text-white">
                                    <span className="text-3xl font-medium opacity-50">₹</span>
                                    <span className="text-8xl font-black tracking-tighter">{offer.offerPrice}</span>
                                </div>
                                <div className="flex items-center justify-center gap-2 py-2 px-4 bg-white/5 border border-white/10 rounded-2xl">
                                    <Clock size={14} className="text-amber-400" />
                                    <span className="text-[10px] font-bold text-white uppercase tracking-widest">Limited Availability</span>
                                </div>
                            </div>
                        </motion.div>
                    </div>
                </div>

                {/* Body Content - Consolidated & Clean */}
                <div className="w-full mt-16 grid grid-cols-1 lg:grid-cols-12 gap-16">
                    {/* Main Side */}
                    <div className="lg:col-span-8 space-y-16">
                        {/* Included Content - Using a clean glass panel */}
                        <div className="space-y-8">
                            <h3 className="text-sm font-black uppercase tracking-[0.2em] text-slate-400 flex items-center gap-3">
                                <BookOpen size={16} /> Program Inclusions
                            </h3>

                            <div className="bg-white/40 backdrop-blur-lg border border-white/60 shadow-xl shadow-slate-200/20 rounded-[2.5rem] p-10">
                                {offer.applicableTo === 'ALL' ? (
                                    <div className="flex flex-col md:flex-row items-center gap-10">
                                        <div className="size-20 rounded-3xl bg-linear-to-br from-blue-600 to-blue-700 shadow-xl shadow-blue-500/20 flex items-center justify-center text-white shrink-0">
                                            <Sparkles size={32} />
                                        </div>
                                        <div className="space-y-3 text-center md:text-left">
                                            <h4 className="text-2xl font-bold text-slate-900">All-Access Pass Enabled</h4>
                                            <p className="text-slate-500 text-sm leading-relaxed font-medium">
                                                Enrolling with this offer grants you unrestricted access to our entire catalog. 
                                                Master skills in design, development, and business without paying for individual courses.
                                            </p>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {offer.courseFilters?.map((course: any) => (
                                            <div key={course._id} className="p-4 rounded-2xl bg-white/60 border border-white hover:bg-white transition-all flex items-center gap-4 group cursor-pointer shadow-xs">
                                                <div className="size-14 rounded-xl bg-slate-100 overflow-hidden shrink-0 relative border border-slate-100">
                                                    <Image src={(course.thumbnail && course.thumbnail !== 'undefined' && course.thumbnail !== 'null') ? course.thumbnail : "/courses/person.png"} alt={course.title} fill sizes="(max-width: 768px) 100vw, 56px" className="object-cover" />
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <h4 className="font-bold text-slate-800 text-xs truncate group-hover:text-blue-600 transition-colors">{course.title}</h4>
                                                    <div className="text-[9px] font-bold text-slate-400 uppercase mt-1 tracking-wider uppercase">{course.level || "Standard"} • 24 Modules</div>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Features Consolidated into a minimalist row */}
                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-8 pt-8 border-t border-slate-100">
                            {[
                                { icon: CheckCircle2, title: "Forever Yours", desc: "One payment, lifetime access", color: "text-emerald-500" },
                                { icon: Users, title: "Private Labs", desc: "Collaborate with experts", color: "text-indigo-500" },
                                { icon: Sparkles, title: "Verified", desc: "Industry recognized certs", color: "text-amber-500" }
                            ].map((feat, i) => (
                                <div key={i} className="flex items-center gap-4 max-w-xs transition-opacity hover:opacity-100 opacity-80">
                                    <div className={cn("shrink-0 p-3 rounded-2xl bg-white shadow-sm border border-slate-50", feat.color)}>
                                        <feat.icon size={20} />
                                    </div>
                                    <div>
                                        <h5 className="font-bold text-slate-900 text-sm leading-none mb-1">{feat.title}</h5>
                                        <p className="text-[11px] text-slate-500 font-medium">{feat.desc}</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    {/* Minimalist Glass Sidebar */}
                    <div className="lg:col-span-4">
                        <div className="sticky top-28 space-y-6">
                            <div className="relative group">
                                <div className="absolute -inset-1 bg-linear-to-br from-blue-500 to-indigo-500 rounded-[2.5rem] blur opacity-10 group-hover:opacity-20 transition-all duration-500" />
                                <div className="relative bg-white/60 backdrop-blur-2xl border border-white shadow-2xl shadow-slate-200/50 rounded-[2.5rem] p-10 space-y-10">
                                    <div className="space-y-6">
                                        <div className="flex items-center justify-between">
                                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">Claim Summary</span>
                                            <div className="flex items-center gap-2 px-2 py-1 bg-green-50 text-green-600 rounded-lg text-[9px] font-bold uppercase tracking-widest">
                                                Active Offer
                                            </div>
                                        </div>

                                        <div className="space-y-4">
                                            <div className="flex items-center gap-3 p-4 bg-white/80 rounded-2xl border border-slate-100">
                                                <Users size={16} className="text-blue-500" />
                                                <span className="text-[11px] font-bold text-slate-700">{offer.claimedCount}+ students enrolled</span>
                                            </div>
                                            {expiryDate && (
                                                <div className="flex items-center gap-3 p-4 bg-red-50/50 rounded-2xl border border-red-100 text-red-600">
                                                    <Clock size={16} />
                                                    <span className="text-[11px] font-bold">Ends {format(expiryDate, "MMM dd")}</span>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    <div className="space-y-6">
                                        <div className="flex items-end justify-between">
                                            <span className="text-3xl font-bold text-slate-900">₹{offer.offerPrice}</span>
                                            <div className="text-right">
                                                <div className="text-[9px] font-bold text-slate-400 uppercase tracking-widest line-through mb-1 opacity-50">₹{offer.offerPrice * 10}</div>
                                                <div className="text-[10px] font-bold text-blue-600 uppercase tracking-widest">Save 90%</div>
                                            </div>
                                        </div>

                                        <Button 
                                            onClick={handleClaim}
                                            disabled={claiming || isExpired}
                                            className="w-full h-14 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs uppercase tracking-[0.2em] transition-all shadow-xl shadow-blue-500/30"
                                        >
                                            {claiming ? (
                                                <div className="size-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            ) : (
                                                <span className="flex items-center gap-2">Proceed to Lock <ChevronRight size={14} /></span>
                                            )}
                                        </Button>
                                    </div>
                                    
                                    <div className="flex justify-center flex-wrap gap-4 pt-4">
                                        <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                            <CreditCard size={10} /> Secure Pay
                                        </div>
                                        <div className="flex items-center gap-1.5 text-[9px] font-bold text-slate-400 uppercase tracking-widest">
                                            <ShieldCheck size={10} /> Verified
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}
