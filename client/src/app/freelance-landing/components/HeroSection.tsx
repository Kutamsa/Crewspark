"use client";
import Image from "next/image";
import Link from "next/link";
import { Star, CheckCircle2 } from "lucide-react";

export default function HeroSection() {
  return (
    <section className="relative bg-[#eaf4ff] md:bg-white overflow-hidden">

      {/* BLUE BACKGROUND CURVE — md+ only (creates the rounded right panel on desktop/tablet) */}
      <div className="absolute top-0 right-0 bottom-0 w-[42%] bg-[#eaf4ff] rounded-tl-[1000px] rounded-bl-[1000px] z-0 hidden md:block" />

      {/* Content Container */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-12 xl:px-16 relative z-20 w-full">

        {/* Two-column flex row — stacks on mobile */}
        <div className="flex flex-col md:flex-row items-center md:items-stretch min-h-[480px] sm:min-h-[540px] md:h-[640px] lg:h-[680px]">

          {/* DECORATIVE SHAPES — desktop only */}
          <div className="absolute top-[15%] left-[46%] w-7 h-9 bg-[#f59e0b] rounded-tl-full rounded-br-full rotate-[15deg] z-10 hidden lg:block pointer-events-none" />
          <div className="absolute top-[58%] left-[49%] w-10 h-3 bg-[#38bdf8] rounded-full -rotate-[20deg] z-10 hidden lg:block pointer-events-none" />
          <div className="absolute bottom-[10%] left-[2%] w-6 h-8 bg-[#f59e0b] rounded-tl-full rounded-br-full -rotate-[25deg] z-10 hidden lg:block pointer-events-none" />
          <div className="absolute top-[18%] right-[10%] w-14 h-14 bg-[#0ea5e9] rounded-full z-10 hidden lg:block pointer-events-none" />
          <div className="absolute top-[48%] right-[20%] w-4 h-6 bg-[#38bdf8] rounded-tr-full rounded-bl-full rotate-[15deg] z-10 hidden lg:block pointer-events-none" />
          <div className="absolute bottom-[18%] right-[8%] w-6 h-8 bg-[#f59e0b] rounded-tr-full rounded-bl-full -rotate-[20deg] z-10 hidden lg:block pointer-events-none" />

          {/* LEFT COLUMN — text */}
          <div className="w-full md:w-[46%] flex flex-col justify-center py-14 sm:py-16 md:py-0 z-20 text-center md:text-left items-center md:items-start">

            <h1 className="text-[32px] sm:text-[40px] md:text-[42px] lg:text-[46px] xl:text-[54px] leading-[1.08] font-bold text-[#111827] tracking-tight mb-5 sm:mb-6">
              <span className="block">
                Vetted experts<div className="text-[#60a5fa]"> Real momentum</div>
              </span>
            </h1>

            <p className="text-[14px] sm:text-[15px] text-slate-500 max-w-[420px] mb-8 sm:mb-10 leading-[1.65]">
              CrewSpark connects businesses with pre-vetted freelancers in design, development, writing, and marketing. Post a project for free - your payment stays in escrow until you approve the work.
            </p>

            <div className="flex flex-col sm:flex-row flex-wrap items-center justify-center md:justify-start gap-3 mb-10 sm:mb-14 relative z-30 w-full sm:w-auto">
              <Link
                href="/login?callbackUrl=/client/post-job"
                className="w-full sm:w-auto h-11 px-5 bg-[#0052ff] hover:bg-blue-700 text-white font-semibold rounded-xl transition-colors flex items-center justify-center text-[15px] cursor-pointer whitespace-nowrap shadow-sm hover:shadow-md"
              >
                Post a project — it&apos;s free &rarr;
              </Link>
              <Link
                href="/browse-freelancers"
                className="w-full sm:w-auto h-11 px-5 bg-white hover:bg-slate-50 text-slate-800 font-semibold rounded-xl border border-slate-300 transition-colors text-[15px] cursor-pointer flex items-center justify-center whitespace-nowrap shadow-2xs hover:border-slate-400"
              >
                Browse freelancers
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center md:justify-start gap-6 sm:gap-10">
              <div className="flex flex-col">
                <span className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">&lt; 15 min</span>
                <span className="text-[11px] sm:text-[12px] font-medium text-slate-400 tracking-wide">Avg. first proposal</span>
              </div>
              <div className="w-px h-8 bg-slate-200 hidden sm:block" />
              <div className="flex flex-col">
                <span className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">99.2%</span>
                <span className="text-[11px] sm:text-[12px] font-medium text-slate-400 tracking-wide">Client satisfaction</span>
              </div>
              <div className="w-px h-8 bg-slate-200 hidden sm:block" />
              <div className="flex flex-col">
                <span className="text-lg sm:text-xl font-extrabold text-slate-900 tracking-tight">1,200+</span>
                <span className="text-[11px] sm:text-[12px] font-medium text-slate-400 tracking-wide">Projects completed</span>
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN — image + floating trust cards, HIDDEN on mobile only, VISIBLE on md+ */}
          <div className="hidden md:flex w-full md:w-[54%] absolute right-0 bottom-0 h-full pointer-events-none justify-end items-end pr-8 lg:pr-24 xl:pr-32 z-20">
            <div className="relative h-full flex items-end justify-end">
              {/* Floating Card: Verified Expert Badge */}
              <div className="hidden lg:flex items-center gap-2.5 bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-[0_14px_40px_-10px_rgba(15,23,42,0.12)] rounded-2xl px-3.5 py-2.5 absolute -left-24 xl:-left-28 bottom-[16%] z-30">
                <div className="flex items-center gap-1 bg-amber-50 border border-amber-100 text-amber-600 px-2 py-1 rounded-lg text-xs font-bold">
                  <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                  <span>4.9</span>
                </div>
                <div className="flex flex-col pr-1">
                  <div className="flex items-center gap-1">
                    <span className="text-[12px] font-bold text-slate-900">Vetted Experts</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0052ff]" />
                  </div>
                  <span className="text-[10.5px] font-medium text-slate-500">Top 5% curated talent</span>
                </div>
              </div>

              <Image
                src="/freelance/hero-expert.png"
                alt="Freelance expert"
                width={864}
                height={1152}
                className="object-contain object-bottom w-auto h-[95%] origin-bottom"
                priority
                unoptimized
              />
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}
