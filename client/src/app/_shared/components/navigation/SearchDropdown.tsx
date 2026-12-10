"use client";

import React, { useEffect, useState, useRef, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Search, Clock, TrendingUp, Sparkles, X, ChevronRight,
  Folder, Layers, Briefcase, Users, ArrowRight, CornerDownLeft
} from "lucide-react";
import { searchTaxonomy, TaxonomyCategoryItem, TaxonomyServiceItem } from "@/lib/searchTaxonomy";

export type SearchScope = "services" | "projects" | "freelancers";

interface SearchDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  query: string;
  scope?: SearchScope;
  onSelectSuggestion: (val: string) => void;
  onSelectCategory?: (categorySlug: string) => void;
  onSelectService?: (categorySlug: string, serviceName: string) => void;
  suggestions?: string[];
}

export default function SearchDropdown({
  isOpen,
  onClose,
  query,
  scope = "services",
  onSelectSuggestion,
  onSelectCategory,
  onSelectService,
  suggestions = []
}: SearchDropdownProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Load recent searches from localStorage
  const loadRecentSearches = () => {
    if (typeof window === "undefined") return;
    const saved = localStorage.getItem("recent-searches");
    if (saved && saved.trim() && saved !== "undefined") {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          setRecentSearches(parsed);
          return;
        }
      } catch (err) {
        console.error(err);
      }
    }
    setRecentSearches([]);
  };

  useEffect(() => {
    loadRecentSearches();
    const handleUpdate = () => loadRecentSearches();
    window.addEventListener("recent_searches_updated", handleUpdate);
    return () => window.removeEventListener("recent_searches_updated", handleUpdate);
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadRecentSearches();
    }
  }, [isOpen]);

  const saveSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const updated = [clean, ...recentSearches.filter(x => x.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
    setRecentSearches(updated);
    localStorage.setItem("recent-searches", JSON.stringify(updated));
    window.dispatchEvent(new Event("recent_searches_updated"));
  };

  const removeRecent = (e: React.MouseEvent, term: string) => {
    e.preventDefault();
    e.stopPropagation();
    const updated = recentSearches.filter(x => x.toLowerCase() !== term.toLowerCase());
    setRecentSearches(updated);
    localStorage.setItem("recent-searches", JSON.stringify(updated));
    window.dispatchEvent(new Event("recent_searches_updated"));
  };

  // Run taxonomy search
  const taxonomyResults = useMemo(() => {
    return searchTaxonomy(query, 4, 6);
  }, [query]);

  // Build flattened selectable items list for keyboard navigation
  type NavItem =
    | { kind: "category"; data: TaxonomyCategoryItem }
    | { kind: "service"; data: TaxonomyServiceItem }
    | { kind: "recent"; title: string }
    | { kind: "query"; title: string };

  const navItems = useMemo<NavItem[]>(() => {
    const trimmed = query.trim();
    const items: NavItem[] = [];

    if (trimmed) {
      // 1. Matched Categories
      taxonomyResults.categories.forEach(c => items.push({ kind: "category", data: c }));
      // 2. Matched Services
      taxonomyResults.services.forEach(s => items.push({ kind: "service", data: s }));
      // 3. Matched Recent
      const matchingRecent = recentSearches.filter(r => r.toLowerCase().includes(trimmed.toLowerCase()));
      matchingRecent.slice(0, 3).forEach(r => items.push({ kind: "recent", title: r }));
      // 4. Fallback search current query
      items.push({ kind: "query", title: trimmed });
    } else {
      // Empty query: recent items + top categories
      recentSearches.slice(0, 4).forEach(r => items.push({ kind: "recent", title: r }));
      taxonomyResults.categories.slice(0, 4).forEach(c => items.push({ kind: "category", data: c }));
      taxonomyResults.services.slice(0, 4).forEach(s => items.push({ kind: "service", data: s }));
    }

    return items;
  }, [query, taxonomyResults, recentSearches]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [query, isOpen]);

  // Execute selection based on nav item
  const handleItemSelect = (item: NavItem) => {
    if (item.kind === "category") {
      onClose();
      if (onSelectCategory) {
        onSelectCategory(item.data.slug);
      } else {
        router.push(`/category/${item.data.slug}`);
      }
    } else if (item.kind === "service") {
      onClose();
      if (onSelectService) {
        onSelectService(item.data.categorySlug, item.data.name);
      } else {
        router.push(`/category/${item.data.categorySlug}?service=${encodeURIComponent(item.data.name)}`);
      }
    } else {
      const term = item.title;
      saveSearch(term);
      onSelectSuggestion(term);
      onClose();
    }
  };

  // Keyboard navigation handler
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!isOpen || navItems.length === 0) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex(prev => (prev + 1) % navItems.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex(prev => (prev - 1 + navItems.length) % navItems.length);
      } else if (e.key === "Enter") {
        if (activeIndex >= 0 && activeIndex < navItems.length) {
          e.preventDefault();
          handleItemSelect(navItems[activeIndex]);
        }
      } else if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, activeIndex, navItems]);

  // Click outside to close
  useEffect(() => {
    const clickHandler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener("mousedown", clickHandler);
    return () => document.removeEventListener("mousedown", clickHandler);
  }, [onClose]);

  if (!isOpen) return null;

  // Text highlight helper
  const highlightMatch = (text: string, highlight: string) => {
    if (!highlight) return <span className="truncate">{text}</span>;
    const parts = text.split(new RegExp(`(${highlight.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')})`, "gi"));
    return (
      <span className="truncate">
        {parts.map((part, i) =>
          part.toLowerCase() === highlight.toLowerCase() ? (
            <span key={i} className="text-blue-600 dark:text-blue-400 font-extrabold">{part}</span>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    );
  };

  const scopeLabel = scope === "projects" ? "Projects" : scope === "freelancers" ? "Freelancers" : "Services";

  return (
    <div
      ref={containerRef}
      className="absolute top-full left-0 right-0 mt-2 bg-white dark:bg-zinc-950 border border-slate-200/90 dark:border-zinc-800 rounded-2xl shadow-2xl z-50 overflow-hidden font-plus-jakarta animate-fadeIn"
    >
      <div className="p-3.5 max-h-[440px] overflow-y-auto space-y-4 [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">

        {/* ── Active Query Mode ── */}
        {query.trim() ? (
          <div className="space-y-3">
            {/* 1. Matched Categories Section */}
            {taxonomyResults.categories.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 px-2.5 pb-1">
                  <Folder className="w-3.5 h-3.5 text-blue-500" />
                  <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Categories
                  </h5>
                </div>
                {taxonomyResults.categories.map((cat) => {
                  const Icon = cat.icon;
                  const itemIndex = navItems.findIndex(n => n.kind === "category" && n.data.id === cat.id);
                  const isHighlighted = activeIndex === itemIndex;

                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleItemSelect({ kind: "category", data: cat })}
                      className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-xl text-xs sm:text-[13px] font-bold transition-all cursor-pointer ${
                        isHighlighted
                          ? "bg-blue-50 dark:bg-zinc-800/80 text-blue-600 dark:text-blue-400"
                          : "text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-900/60"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2">
                        <div className="w-7 h-7 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="truncate">
                          <div className="flex items-center gap-2">
                            {highlightMatch(cat.name, query)}
                            <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 bg-blue-100/60 dark:bg-blue-950/60 px-1.5 py-0.2 rounded uppercase">
                              Category
                            </span>
                          </div>
                          <p className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 truncate">
                            {cat.desc}
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            )}

            {/* 2. Matched Services Section */}
            {taxonomyResults.services.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 px-2.5 pb-1">
                  <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                  <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Services
                  </h5>
                </div>
                {taxonomyResults.services.map((svc) => {
                  const Icon = svc.categoryIcon;
                  const itemIndex = navItems.findIndex(n => n.kind === "service" && n.data.id === svc.id);
                  const isHighlighted = activeIndex === itemIndex;

                  return (
                    <button
                      key={svc.id}
                      type="button"
                      onClick={() => handleItemSelect({ kind: "service", data: svc })}
                      className={`w-full flex items-center justify-between text-left px-3 py-2 rounded-xl text-xs sm:text-[13px] font-bold transition-all cursor-pointer ${
                        isHighlighted
                          ? "bg-indigo-50 dark:bg-zinc-800/80 text-indigo-600 dark:text-indigo-400"
                          : "text-slate-800 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-900/60"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2 truncate">
                        <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                          <Icon className="w-3.5 h-3.5" />
                        </div>
                        <div className="truncate">
                          <div className="flex items-center gap-1.5 truncate">
                            {highlightMatch(svc.name, query)}
                            {svc.badge && (
                              <span className="text-[9.5px] font-extrabold text-amber-600 dark:text-amber-400 bg-amber-100/60 dark:bg-amber-950/60 px-1 py-0.2 rounded uppercase">
                                {svc.badge}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 truncate block">
                            in {svc.categoryName}
                          </span>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-400 group-hover:text-slate-600 dark:text-zinc-500 shrink-0">
                        View Service &rarr;
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* 3. Matching Recent Searches */}
            {recentSearches.filter(r => r.toLowerCase().includes(query.toLowerCase())).length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center gap-1.5 px-2.5 pb-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Recent Searches
                  </h5>
                </div>
                {recentSearches
                  .filter(r => r.toLowerCase().includes(query.toLowerCase()))
                  .slice(0, 3)
                  .map((item, idx) => {
                    const itemIndex = navItems.findIndex(n => n.kind === "recent" && n.title === item);
                    const isHighlighted = activeIndex === itemIndex;

                    return (
                      <div
                        key={idx}
                        onClick={() => handleItemSelect({ kind: "recent", title: item })}
                        className={`flex items-center justify-between px-3 py-1.5 rounded-xl text-xs sm:text-[13px] font-semibold cursor-pointer transition-colors ${
                          isHighlighted
                            ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-white"
                            : "hover:bg-slate-50 dark:hover:bg-zinc-900/40 text-slate-700 dark:text-zinc-300"
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1 truncate">
                          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          {highlightMatch(item, query)}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => removeRecent(e, item)}
                          className="p-1 rounded-full text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Empty state if nothing matched */}
            {taxonomyResults.categories.length === 0 && taxonomyResults.services.length === 0 && (
              <div className="py-6 text-center text-slate-450 dark:text-zinc-500 text-xs font-semibold">
                No matching categories or services found for &ldquo;{query}&rdquo;
              </div>
            )}
          </div>
        ) : (
          /* ── Empty Query Mode: Recent, Categories, Popular ── */
          <div className="space-y-4">
            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <div className="space-y-1">
                <div className="flex items-center justify-between px-2.5 pb-1">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-400" />
                    <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                      Recent Searches
                    </h5>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setRecentSearches([]);
                      localStorage.removeItem("recent-searches");
                      window.dispatchEvent(new Event("recent_searches_updated"));
                    }}
                    className="text-[10px] font-bold text-slate-400 hover:text-rose-500 transition-colors cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5 px-2">
                  {recentSearches.map((item, idx) => (
                    <div
                      key={idx}
                      onClick={() => handleItemSelect({ kind: "recent", title: item })}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 rounded-lg text-xs font-medium text-slate-700 dark:text-zinc-300 hover:border-slate-300 dark:hover:border-zinc-700 cursor-pointer transition-all"
                    >
                      <span className="truncate max-w-[140px]">{item}</span>
                      <button
                        type="button"
                        onClick={(e) => removeRecent(e, item)}
                        className="text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Top Categories Grid */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 px-2.5">
                <Folder className="w-3.5 h-3.5 text-blue-500" />
                <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Explore Categories
                </h5>
              </div>
              <div className="grid grid-cols-2 gap-2 px-1">
                {taxonomyResults.categories.map((cat) => {
                  const Icon = cat.icon;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => handleItemSelect({ kind: "category", data: cat })}
                      className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-200/60 dark:border-zinc-800/80 hover:border-blue-300 dark:hover:border-blue-800/80 bg-white dark:bg-zinc-900 hover:bg-blue-50/30 dark:hover:bg-zinc-800/50 transition-all text-left cursor-pointer group"
                    >
                      <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-800 dark:text-zinc-200 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                          {cat.name}
                        </p>
                        <p className="text-[10.5px] font-normal text-slate-400 dark:text-zinc-500 truncate">
                          {cat.desc}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Popular Services Chips */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 px-2.5">
                <TrendingUp className="w-3.5 h-3.5 text-indigo-500" />
                <h5 className="text-[10px] font-black uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Trending Services
                </h5>
              </div>
              <div className="flex flex-wrap gap-1.5 px-2">
                {taxonomyResults.services.map((svc) => (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => handleItemSelect({ kind: "service", data: svc })}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100/70 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-colors cursor-pointer border border-indigo-200/50 dark:border-indigo-800/40"
                  >
                    <span>{svc.name}</span>
                    <span className="text-[10px] opacity-60">in {svc.categoryName}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Bottom Action Bar: Run Global Search ── */}
      {query.trim() && (
        <div className="px-3 py-2.5 bg-slate-50 dark:bg-zinc-900/90 border-t border-slate-200/80 dark:border-zinc-800 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2 text-slate-600 dark:text-zinc-400 truncate mr-2">
            <Search className="w-3.5 h-3.5 text-blue-500 shrink-0" />
            <span className="truncate">
              Search all <span className="font-bold text-slate-900 dark:text-white">{scopeLabel}</span> for &ldquo;<span className="font-bold text-blue-600 dark:text-blue-400">{query.trim()}</span>&rdquo;
            </span>
          </div>
          <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-400 shrink-0">
            <span>Press</span>
            <kbd className="px-1.5 py-0.5 rounded bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 font-mono text-[10px] shadow-2xs flex items-center gap-0.5">
              Enter <CornerDownLeft className="w-2.5 h-2.5" />
            </kbd>
          </div>
        </div>
      )}
    </div>
  );
}
