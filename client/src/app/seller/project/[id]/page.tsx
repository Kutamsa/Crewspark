"use client";

import React, { useState, useEffect } from "react";
import {
    ArrowLeft,
    ChevronLeft,
    Folder,
    Share2,
    Star,
    ShieldCheck,
    Clock,
    Calendar,
    Briefcase,
    FileText,
    Banknote,
    MapPin,
    CheckCircle2,
    MessageCircle,
    Bookmark,
    ChevronDown,
    Check,
    X,
    ArrowRight,
    Send,
    Users,
    Paperclip,
    Download,
    Link as LinkIcon
} from "lucide-react";
import { ProjectDetailSkeleton } from "@/components/skeletons/variants/ProjectDetailSkeleton";
import { useRouter, useParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { freelanceApi } from "@/lib/freelance-api";
import { FreelanceProject, SellerSummary } from "@/types/freelance";
import { getAvatarUrl } from "@/lib/utils";
import { toast } from "sonner";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { useMyProposals } from "@/hooks/freelance/useProposals";
import ComposeMessageModal from "@/components/messaging/ComposeMessageModal";
import { ProposalModal } from "@/app/seller/marketplace/components/ProposalModal";

export default function ProjectDetailsPage() {
    const router = useRouter();
    const params = useParams();
    const projectId = params?.id as string;
    const { data: session } = useSession();
    const queryClient = useQueryClient();

    const { data: myProposals } = useMyProposals({
        enabled: !!session?.user
    });

    const userProposal = (myProposals || []).find((p: any) => {
        const pId = p.projectId?._id || p.projectId?.id || p.projectId;
        const status = (p.status || '').toLowerCase();
        return String(pId) === String(projectId) && status !== 'withdrawn' && status !== 'rejected' && status !== 'declined';
    });

    const [project, setProject] = useState<FreelanceProject | null>(null);
    const [clientProfileData, setClientProfileData] = useState<any>(null);
    const [clientStats, setClientStats] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    // Safely extract the populated client object from the union type string | SellerSummary
    const clientProfile: SellerSummary | null =
        project && typeof project.clientId === 'object' ? project.clientId : null;

    // Proposal Submission State
    const [isProposalModalOpen, setIsProposalModalOpen] = useState(false);
    const [isComposeModalOpen, setIsComposeModalOpen] = useState(false);
    const [isSubmittingProposal, setIsSubmittingProposal] = useState(false);
    const [isSubmitted, setIsSubmitted] = useState(false);
    const [proposalText, setProposalText] = useState("");
    const [bidAmount, setBidAmount] = useState("");
    const [proposalDuration, setProposalDuration] = useState("");
    const [milestones, setMilestones] = useState<any[]>([]);
    const [isSaved, setIsSaved] = useState(false);

    useEffect(() => {
        if (typeof window !== "undefined" && projectId) {
            const checkSavedStatus = async () => {
                let localSaved = false;
                const savedRaw = localStorage.getItem("saved_projects");
                if (savedRaw && savedRaw.trim() && savedRaw !== "undefined") {
                    try {
                        const savedList = JSON.parse(savedRaw);
                        if (Array.isArray(savedList)) {
                            localSaved = savedList.some((p: any) => String(p._id || p.id) === String(projectId));
                        }
                    } catch (e) { }
                }

                if (localSaved) {
                    setIsSaved(true);
                } else {
                    try {
                        const savedIds = await freelanceApi.getSavedProjectIds();
                        if (Array.isArray(savedIds)) {
                            setIsSaved(savedIds.some((id: any) => String(id) === String(projectId)));
                        }
                    } catch (e) { }
                }
            };
            checkSavedStatus();
        }
    }, [projectId]);

    const handleToggleSave = async () => {
        if (!project) return;
        const projectKey = project._id || (project as any).id;
        if (!projectKey) return;

        const savedRaw = localStorage.getItem("saved_projects");
        let savedList: any[] = [];
        if (savedRaw && savedRaw.trim() && savedRaw !== "undefined") {
            try {
                savedList = JSON.parse(savedRaw);
                if (!Array.isArray(savedList)) savedList = [];
            } catch (e) {
                savedList = [];
            }
        }

        const index = savedList.findIndex((p: any) => String(p._id || p.id) === String(projectKey));

        try {
            if (index > -1) {
                savedList.splice(index, 1);
                setIsSaved(false);
                await freelanceApi.unsaveProject(projectKey).catch(() => null);
                toast.success("Project removed from saved list");
            } else {
                savedList.push(project);
                setIsSaved(true);
                await freelanceApi.saveProject(projectKey).catch(() => null);
                toast.success("Project saved successfully!");
            }
            localStorage.setItem("saved_projects", JSON.stringify(savedList));
        } catch (err) {
            toast.error("Failed to update bookmark state");
        }
    };

    useEffect(() => {
        const fetchProjectData = async () => {
            try {
                setLoading(true);
                const projectData = await freelanceApi.getProject(projectId);
                setProject(projectData);

                const clientId = typeof projectData.clientId === 'string'
                    ? projectData.clientId
                    : (projectData.clientId as any)?._id;

                if (clientId) {
                    const [stats, cpRes] = await Promise.all([
                        freelanceApi.getClientStats(clientId),
                        freelanceApi.getClientProfile(clientId)
                    ]);
                    if (stats) setClientStats(stats);
                    if (cpRes) setClientProfileData(cpRes);
                }
            } catch (error) {
                console.error("Error fetching project:", error);
                toast.error("Failed to load project details");
            } finally {
                setLoading(false);
            }
        };

        if (projectId) {
            fetchProjectData();
        }
    }, [projectId]);

    const handleProposalSubmit = async () => {
        if (!proposalText || !bidAmount) {
            toast.error("Please fill in all required fields.");
            return;
        }

        setIsSubmittingProposal(true);
        try {
            await freelanceApi.submitProposal(projectId, {
                coverLetter: proposalText,
                bidAmount: Number(bidAmount),
                estimatedDays: parseInt(proposalDuration),
                milestones,
            });

            toast.success("Proposal submitted successfully");
            setIsSubmitted(true);
            queryClient.invalidateQueries({ queryKey: ['my-proposals'] });
            queryClient.invalidateQueries({ queryKey: ['project-proposals'] });
            queryClient.invalidateQueries({ queryKey: ['marketplace-projects-all'] });
            queryClient.invalidateQueries({ queryKey: ['marketplace-projects-featured'] });
            queryClient.invalidateQueries({ queryKey: ['marketplace-aggregations'] });

            setTimeout(() => {
                setIsProposalModalOpen(false);
                setIsSubmitted(false);
                setProposalText("");
                setBidAmount("");
                setMilestones([]);
                router.refresh();
            }, 2000);
        } catch (err: any) {
            console.error("Proposal error:", err);
            toast.error(err?.response?.data?.message || "Failed to submit proposal.");
        } finally {
            if (!isSubmitted) {
                setIsSubmittingProposal(false);
            }
        }
    };

    const resolveFileUrl = (url: string) => {
        if (!url) return '';
        if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:') || url.startsWith('data:')) {
            return url;
        }
        const backendBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api';
        const hostBase = backendBase.replace(/\/api\/?$/, '');
        const cleanPath = url.startsWith('/') ? url : `/${url}`;
        return `${hostBase}${cleanPath}`;
    };

    const handleDownloadFile = (url: string, fileName?: string) => {
        if (!url) {
            toast.error("File URL is unavailable");
            return;
        }
        const fullUrl = resolveFileUrl(url);
        fetch(fullUrl)
            .then(async (res) => {
                const blob = await res.blob();
                let mimeType = blob.type;
                if (!mimeType || mimeType === 'application/octet-stream' || mimeType === 'binary/octet-stream') {
                    const arr = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
                    if (arr[0] === 0x25 && arr[1] === 0x50 && arr[2] === 0x44 && arr[3] === 0x46 && arr[4] === 0x2D) {
                        mimeType = 'application/pdf';
                    } else if (arr[0] === 0x50 && arr[1] === 0x4B && arr[2] === 0x03 && arr[3] === 0x04) {
                        mimeType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
                    }
                }
                const blobUrl = URL.createObjectURL(blob);
                const link = document.createElement("a");
                let finalFileName = fileName || "attachment";
                if (!finalFileName.includes('.')) {
                    let ext = "";
                    if (mimeType === "application/pdf") ext = ".pdf";
                    else if (mimeType === "application/msword") ext = ".doc";
                    else if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") ext = ".docx";
                    else if (mimeType === "image/jpeg") ext = ".jpg";
                    else if (mimeType === "image/png") ext = ".png";
                    else if (mimeType === "image/webp") ext = ".webp";
                    else if (mimeType === "image/svg+xml") ext = ".svg";
                    else if (mimeType === "text/csv") ext = ".csv";
                    else if (mimeType.startsWith("video/")) ext = "." + mimeType.split("/")[1];
                    if (ext) finalFileName += ext;
                }
                link.href = blobUrl;
                link.download = finalFileName;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(blobUrl);
                toast.success("Downloading attachment...");
            })
            .catch(() => {
                window.open(fullUrl, '_blank');
                toast.info("Opening file in new tab...");
            });
    };

    return (
        <div className="w-full min-h-screen bg-slate-50/70 dark:bg-zinc-950 font-plus-jakarta text-slate-900 dark:text-zinc-100 pb-12">

            <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-20 sm:pt-24 pb-16">
                <div className="grid grid-cols-1 lg:grid-cols-[1fr_340px] gap-4 items-start">

                    {/* Left Column: Master Card Enclosing Entire Project Details */}
                    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-slate-200/80 dark:border-zinc-800 shadow-xs p-6 sm:p-8 space-y-6 relative overflow-hidden">
                        {loading ? (
                            <ProjectDetailSkeleton withLayout={false} column="left" />
                        ) : (
                            <>
                                {/* Flush Top-Left Corner Solid Back Button */}
                                <button
                                    onClick={() => router.back()}
                                    className="absolute top-0 left-0 h-10 px-4 flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs sm:text-sm rounded-tl-2xl rounded-br-xl shadow-xs transition-all cursor-pointer group z-20"
                                    title="Back to Projects"
                                    aria-label="Back to Projects"
                                >
                                    <ChevronLeft size={16} className="group-hover:-translate-x-0.5 transition-transform shrink-0" />
                                    <span>Back</span>
                                </button>

                                {/* Top Row: Centered Category Meta (Center), Action Buttons (Right) */}
                                <div className="flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap relative">
                                    {/* Left spacer matching corner button width */}
                                    <div className="w-20 shrink-0 hidden sm:block" />

                                    {/* Center: Centered Category & Timing Metadata */}
                                    <div className="flex-1 flex items-center justify-center gap-2 flex-wrap text-xs sm:text-sm font-medium text-slate-500 dark:text-zinc-400 text-center">
                                        <div className="flex items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-300">
                                            <Folder size={14} className="text-slate-400 dark:text-zinc-500 shrink-0" />
                                            <span>{project?.category || "Programming & Tech"}</span>
                                        </div>
                                        <span className="text-slate-300 dark:text-zinc-700">·</span>
                                        <span>Posted {project?.createdAt ? new Date(project.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "Recently"}</span>
                                    </div>

                                    {/* Right: Bookmark & Share Actions */}
                                    <div className="flex items-center gap-2 shrink-0">
                                        <button
                                            onClick={handleToggleSave}
                                            className={`w-9 h-9 flex items-center justify-center bg-white dark:bg-zinc-900 border rounded-lg transition-all cursor-pointer shrink-0 shadow-2xs ${
                                                isSaved
                                                    ? "border-indigo-300 dark:border-indigo-800 text-indigo-600 dark:text-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30"
                                                    : "border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/80"
                                            }`}
                                            title={isSaved ? "Saved Project" : "Save Project"}
                                        >
                                            <Bookmark size={16} fill={isSaved ? "currentColor" : "none"} />
                                        </button>

                                        <button
                                            onClick={() => {
                                                if (typeof window !== 'undefined') {
                                                    navigator.clipboard.writeText(window.location.href);
                                                    toast.success("Project link copied to clipboard!");
                                                }
                                            }}
                                            className="w-9 h-9 flex items-center justify-center bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 rounded-lg text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/80 shadow-2xs transition-all cursor-pointer shrink-0"
                                            title="Share Project"
                                        >
                                            <Share2 size={16} className="text-slate-700 dark:text-zinc-300" />
                                        </button>
                                    </div>
                                </div>

                                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-zinc-50 tracking-tight font-plus-jakarta leading-snug break-words">
                                    {project?.title}
                                </h1>

                                    <div className="w-full rounded-md border border-slate-100 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-sm overflow-hidden">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-zinc-800">

                                            {/* Budget Range */}
                                            <div className="flex items-center gap-3 px-5 py-4 sm:py-5">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400">
                                                    <Banknote size={17} strokeWidth={2} />
                                                </div>

                                                <div className="min-w-0 flex flex-col gap-1">
                                                    <span className="font-plus-jakarta text-[10px] sm:text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                                        Budget Range
                                                    </span>

                                                    <span className="font-mono tabular-nums text-sm sm:text-base font-black text-slate-900 dark:text-zinc-50 truncate">
                                                        ₹{project?.budgetMin.toLocaleString()} - ₹{project?.budgetMax.toLocaleString()}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Duration */}
                                            <div className="flex items-center gap-3 px-5 py-4 sm:py-5">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400">
                                                    <Clock size={17} strokeWidth={2} />
                                                </div>

                                                <div className="flex flex-col gap-1">
                                                    <span className="font-plus-jakarta text-[10px] sm:text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                                        Duration
                                                    </span>

                                                    <span className="font-mono tabular-nums text-sm sm:text-base font-black text-slate-900 dark:text-zinc-50">
                                                        {project?.durationDays} Days
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Project Type */}
                                            <div className="flex items-center gap-3 px-5 py-4 sm:py-5">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                                                    <Briefcase size={17} strokeWidth={2} />
                                                </div>

                                                <div className="flex flex-col gap-1">
                                                    <span className="font-plus-jakarta text-[10px] sm:text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                                        Project Type
                                                    </span>

                                                    <span className="font-plus-jakarta text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                                                        {project?.budgetType === 'fixed'
                                                            ? 'Fixed Price'
                                                            : (
                                                                process.env.NEXT_PUBLIC_ENABLE_HOURLY_CONTRACTS === 'true' &&
                                                                project?.budgetType === 'hourly'
                                                            )
                                                                ? 'Hourly'
                                                                : 'Legacy Project'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Vacancies */}
                                            <div className="flex items-center gap-3 px-5 py-4 sm:py-5">
                                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                                                    <Users size={17} strokeWidth={2} />
                                                </div>

                                                <div className="flex flex-col gap-1">
                                                    <span className="font-plus-jakarta text-[10px] sm:text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                                        Vacancies
                                                    </span>

                                                    <span className="font-plus-jakarta text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-100">
                                                        {(project as any)?.vacancies ?? (project as any)?.freelancersNeeded ?? (project as any)?.noOfVacancies ?? 1} Open
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                {/* Description Section */}
                                <div className="space-y-4">
                                    <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 tracking-tight">Description</h2>
                                    <div className="space-y-4 text-slate-500 dark:text-zinc-400 text-[15px] font-medium leading-relaxed max-w-3xl">
                                        {project?.description.split('\n').map((para, i) => (
                                            <p key={i}>{para}</p>
                                        ))}
                                    </div>
                                </div>

                                {/* Skills Section */}
                                <div className="space-y-4">
                                    <h2 className="text-lg font-bold text-[#0F172A]">Skills required</h2>
                                    <div className="flex flex-wrap gap-2.5">
                                        {project?.skillsRequired.map((skill, i) => (
                                            <span
                                                key={i}
                                                className="h-8.5 px-4.5 flex items-center justify-center border border-blue-100 bg-white rounded-full text-blue-600 text-xs font-semibold shadow-sm"
                                            >
                                                {skill}
                                            </span>
                                        ))}
                                    </div>
                                </div>

                                 {/* Attachments & Links Section */}
                                 {((project?.attachments && project.attachments.length > 0) || (project?.links && project.links.length > 0)) && (
                                     <div className="space-y-4 pt-2">
                                         <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 tracking-tight">
                                             Attachments & Links
                                         </h2>

                                         <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                             {project.attachments?.map((fileItem: any, idx: number) => {
                                                 const fileUrl = typeof fileItem === 'string' ? fileItem : fileItem?.url || fileItem?.fileUrl || '';
                                                 const fileName = typeof fileItem === 'object' && fileItem?.name ? fileItem.name : (fileUrl.includes('/') ? fileUrl.split('/').pop()?.split('?')[0] : (fileUrl || `Attachment_${idx + 1}`));
                                                 return (
                                                     <div
                                                         key={`file-${idx}`}
                                                         onClick={() => window.open(resolveFileUrl(fileUrl), '_blank')}
                                                         className="flex items-center justify-between p-3.5 bg-slate-50/60 dark:bg-zinc-800/50 border border-slate-200/80 dark:border-zinc-800 hover:border-indigo-300 rounded-xl group transition-all cursor-pointer shadow-2xs"
                                                         title="Click to view file in new tab"
                                                     >
                                                         <div className="flex items-center gap-3 min-w-0">
                                                             <div className="w-9 h-9 bg-rose-50 dark:bg-rose-950/30 text-rose-500 rounded-lg flex items-center justify-center shrink-0">
                                                                 <FileText size={16} />
                                                             </div>
                                                             <div className="min-w-0">
                                                                 <div className="text-xs font-bold text-slate-900 dark:text-zinc-100 truncate max-w-[180px]">
                                                                     {fileName}
                                                                 </div>
                                                                 <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                                                                     Project Attachment
                                                                 </span>
                                                             </div>
                                                         </div>
                                                         <button
                                                             type="button"
                                                             onClick={(e) => {
                                                                 e.stopPropagation();
                                                                 handleDownloadFile(fileUrl, fileName);
                                                             }}
                                                             className="w-7 h-7 rounded-full bg-white dark:bg-zinc-800 text-slate-400 group-hover:text-indigo-600 transition-colors flex items-center justify-center shadow-2xs cursor-pointer"
                                                             title="Download File"
                                                         >
                                                             <Download size={13} />
                                                         </button>
                                                     </div>
                                                 );
                                             })}

                                             {project.links?.map((link: string, idx: number) => (
                                                 <div
                                                     key={`link-${idx}`}
                                                     onClick={() => window.open(link, '_blank')}
                                                     className="flex items-center justify-between p-3.5 bg-slate-50/60 dark:bg-zinc-800/50 border border-slate-200/80 dark:border-zinc-800 hover:border-indigo-300 rounded-xl group transition-all cursor-pointer shadow-2xs"
                                                 >
                                                     <div className="flex items-center gap-3 min-w-0">
                                                         <div className="w-9 h-9 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-500 rounded-lg flex items-center justify-center shrink-0">
                                                             <LinkIcon size={16} />
                                                         </div>
                                                         <div className="min-w-0">
                                                             <div className="text-xs font-bold text-indigo-600 dark:text-indigo-400 truncate max-w-[180px]">
                                                                 {link}
                                                             </div>
                                                             <span className="text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                                                                 External Reference
                                                             </span>
                                                         </div>
                                                     </div>
                                                 </div>
                                             ))}
                                         </div>
                                     </div>
                                 )}

                                {/* Project Activity */}
                                <div className="space-y-5 pt-2">
                                    <h2 className="font-plus-jakarta text-lg sm:text-xl font-bold text-slate-900 dark:text-zinc-100 tracking-tight">
                                        Project Activity
                                    </h2>

                                    <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-0">
                                        {/* Proposals */}
                                        <div className="flex items-center gap-3 py-2 sm:py-2 sm:pr-6">
                                            <Users
                                                size={17}
                                                className="shrink-0 text-violet-500 dark:text-violet-400"
                                            />

                                            <div className="flex items-center gap-3 sm:gap-10 w-full sm:w-auto">
                                                <span className="font-plus-jakarta text-[10px] sm:text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                                    Proposals
                                                </span>

                                                <span className="font-mono tabular-nums text-base sm:text-lg font-black text-slate-900 dark:text-zinc-50">
                                                    {project?.proposalCount || 0}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Last Viewed */}
                                        <div className="flex items-center gap-3 py-2 sm:py-2 sm:px-6">
                                            <Clock
                                                size={17}
                                                className="shrink-0 text-blue-500 dark:text-blue-400"
                                            />

                                            <div className="flex items-center gap-3 sm:gap-10 w-full sm:w-auto">
                                                <span className="font-plus-jakarta text-[10px] sm:text-xs font-bold text-slate-500 dark:text-zinc-400 uppercase tracking-wider">
                                                    Last Viewed
                                                </span>

                                                <span className="font-mono tabular-nums text-xs sm:text-sm font-bold text-slate-500 dark:text-zinc-400">
                                                    Just now
                                                </span>
                                            </div>
                                        </div>

                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {/* Right Column: Sidebar */}
                    <div className="sticky top-6">
                        <div className="bg-white rounded-2xl p-6 shadow-[0_8px_40px_rgba(0,0,0,0.03)] border border-slate-100/80 flex flex-col gap-6.5">
                            {loading ? (
                                <ProjectDetailSkeleton withLayout={false} column="right" />
                            ) : (
                                <>
                                    {/* Client Header */}
                                    {(() => {
                                        const resolvedClientId = typeof project?.clientId === 'string'
                                            ? project.clientId
                                            : (project?.clientId as any)?._id || (project?.clientId as any)?.id;

                                        const rawClientObj = (project?.clientId && typeof project.clientId === 'object') ? (project.clientId as any) : null;
                                        const cp = clientProfileData?.clientProfile || (project as any)?.clientProfile || rawClientObj?.clientProfile || null;
                                        const clientUser = clientProfileData?.user || rawClientObj || null;

                                        const companyName =
                                            cp?.companyName ||
                                            rawClientObj?.companyName ||
                                            rawClientObj?.employerData?.companyName ||
                                            "";

                                        const personName =
                                            clientUser?.firstName || clientUser?.lastName
                                                ? `${clientUser?.firstName || ''} ${clientUser?.lastName || ''}`.trim()
                                                : clientUser?.name || "";

                                        const displayName = companyName || personName || "Client";

                                        const rawAvatar =
                                            cp?.companyLogo ||
                                            rawClientObj?.companyLogo ||
                                            rawClientObj?.employerData?.companyLogo ||
                                            clientUser?.avatar ||
                                            rawClientObj?.avatar ||
                                            rawClientObj?.profileImage ||
                                            "";

                                        const avatarSrc = rawAvatar ? getAvatarUrl(rawAvatar) : "";

                                        const initials = (companyName || personName || "Client")
                                            .trim()
                                            .split(/\s+/)
                                            .slice(0, 2)
                                            .map((w: string) => w[0]?.toUpperCase() || '')
                                            .join('') || "CL";

                                        const locationStr =
                                            cp?.location ||
                                            rawClientObj?.location ||
                                            clientUser?.city ||
                                            rawClientObj?.city ||
                                            "Remote";

                                        return (
                                            <div
                                                className={`flex gap-3.5 ${resolvedClientId ? "cursor-pointer group/client hover:opacity-90 transition-opacity" : ""}`}
                                                onClick={() => {
                                                    if (resolvedClientId) {
                                                        router.push(`/profile/client/${resolvedClientId}?view=client`);
                                                    }
                                                }}
                                            >
                                                <div className="size-11 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden border border-slate-200/50 shrink-0">
                                                    {avatarSrc ? (
                                                        <img
                                                            src={avatarSrc}
                                                            alt={displayName}
                                                            className="w-full h-full object-cover"
                                                        />
                                                    ) : (
                                                        <span className="text-slate-500 text-sm font-bold uppercase">
                                                            {initials}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex flex-col justify-center min-w-0">
                                                    <h3 className="text-base font-bold text-[#0F172A] leading-tight group-hover/client:text-indigo-600 transition-colors truncate">
                                                        {displayName}
                                                    </h3>
                                                    <div className="flex items-center gap-1 mt-0.5">
                                                        <Star size={12} className="fill-amber-400 text-amber-400" />
                                                        <span className="text-xs font-semibold text-[#0F172A]">
                                                            {clientStats?.rating || "4.9"} <span className="text-slate-400 font-medium">({clientStats?.reviewsCount || "0"})</span>
                                                        </span>
                                                    </div>
                                                    <div className="flex items-center gap-1 text-slate-400 mt-0.5">
                                                        <MapPin size={10} />
                                                        <span className="text-xs font-semibold truncate">{locationStr}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })()}

                                    {/* Verification List */}
                                    <div className="space-y-3 pt-1">
                                        <div className="flex items-center gap-2.5 text-[#10B981]">
                                            <CheckCircle2 size={15} />
                                            <span className="text-xs font-semibold text-slate-600">Payment verified</span>
                                        </div>
                                        <div className="flex items-center gap-2.5 text-[#10B981]">
                                            <CheckCircle2 size={15} />
                                            <span className="text-xs font-semibold text-slate-600">Identity verified</span>
                                        </div>
                                    </div>

                                    <div className="h-[1px] w-full bg-slate-100" />

                                    {/* Hiring Stats */}
                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="flex flex-col">
                                            <span className="text-base font-bold text-[#0F172A]">{clientStats?.hireRate || 0}%</span>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Hire rate</span>
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-base font-bold text-[#0F172A]">{clientStats?.avgResponseTime || '<2h'}</span>
                                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Avg response</span>
                                        </div>
                                    </div>

                                    <div className="h-[1px] w-full bg-slate-100" />

                                    {/* Action Buttons */}
                                    <div className="flex flex-col gap-3">
                                        {(userProposal || isSubmitted) ? (
                                            <button
                                                type="button"
                                                disabled
                                                className="w-full h-10 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/70 rounded-lg flex items-center justify-center gap-2 text-sm font-bold shadow-xs cursor-default"
                                            >
                                                <CheckCircle2 size={16} className="text-emerald-600 dark:text-emerald-400" /> Submitted
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => setIsProposalModalOpen(true)}
                                                className="w-full h-10 bg-[#2563EB] text-white rounded-lg flex items-center justify-center gap-2 text-sm font-bold transition-all hover:bg-blue-700 active:scale-95 shadow cursor-pointer"
                                            >
                                                <Send size={14} className="rotate-[-20deg]" /> Submit Proposal
                                            </button>
                                        )}
                                        <div className="grid grid-cols-2 gap-2.5">
                                            <button
                                                type="button"
                                                onClick={handleToggleSave}
                                                className={`h-9.5 rounded-lg border flex items-center justify-center gap-1.5 text-sm font-bold transition-all ${isSaved ? 'bg-indigo-50 border-indigo-200 text-indigo-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}
                                            >
                                                <Bookmark size={14} fill={isSaved ? "currentColor" : "none"} />
                                                {isSaved ? "Saved" : "Save"}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    const resolvedClientId = typeof project?.clientId === 'string'
                                                        ? project.clientId
                                                        : (project?.clientId as any)?._id || (project?.clientId as any)?.id;
                                                    if (!resolvedClientId) {
                                                        toast.error("Client details not available");
                                                        return;
                                                    }
                                                    setIsComposeModalOpen(true);
                                                }}
                                                className="h-9.5 rounded-lg border border-slate-200 flex items-center justify-center gap-1.5 text-sm font-bold text-slate-600 hover:bg-slate-50 transition-all cursor-pointer active:scale-95"
                                            >
                                                <MessageCircle size={14} /> Message
                                            </button>
                                        </div>
                                        {(userProposal || isSubmitted) ? (
                                            <p className="text-[12px] font-semibold text-emerald-700 dark:text-emerald-400 text-center px-2 leading-relaxed mt-1 flex items-center justify-center gap-1">
                                                <CheckCircle2 size={13} className="shrink-0" />
                                                <span>You have submitted a proposal for this project.</span>
                                            </p>
                                        ) : (
                                            <p className="text-[13px] font-medium text-slate-400 text-center px-2 leading-relaxed mt-1">
                                                Apply within 24 hrs — proposals sent early get <span className="font-bold text-blue-600">3x more views</span>.
                                            </p>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Proposal Modal (using unified shared component supporting custom milestones) */}
            <ProposalModal
                isOpen={isProposalModalOpen}
                onClose={() => setIsProposalModalOpen(false)}
                project={project}
                isEditProposal={false}
                isSubmitting={isSubmittingProposal}
                isSubmitted={isSubmitted}
                bidAmount={bidAmount}
                setBidAmount={setBidAmount}
                proposalText={proposalText}
                setProposalText={setProposalText}
                proposalDuration={proposalDuration}
                setProposalDuration={setProposalDuration}
                milestones={milestones}
                setMilestones={setMilestones}
                onSubmit={handleProposalSubmit}
            />

            {/* Compose Message Modal */}
            {(() => {
                const resolvedClientId = typeof project?.clientId === 'string'
                    ? project.clientId
                    : (project?.clientId as any)?._id || (project?.clientId as any)?.id;
                const rawClientObj = (project?.clientId && typeof project.clientId === 'object') ? (project.clientId as any) : null;
                const cp = clientProfileData?.clientProfile || (project as any)?.clientProfile || rawClientObj?.clientProfile || null;
                const clientUser = clientProfileData?.user || rawClientObj || null;
                const recipientName =
                    cp?.companyName ||
                    rawClientObj?.companyName ||
                    rawClientObj?.employerData?.companyName ||
                    (clientUser?.firstName ? `${clientUser.firstName} ${clientUser.lastName ?? ''}`.trim() : "") ||
                    "Client";
                return resolvedClientId ? (
                    <ComposeMessageModal
                        isOpen={isComposeModalOpen}
                        onClose={() => setIsComposeModalOpen(false)}
                        recipientId={resolvedClientId}
                        recipientName={recipientName}
                    />
                ) : null;
            })()}
        </div>
    );
}
