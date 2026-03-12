"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import Link from "next/link";
import {
    ArrowLeft, Upload, X, Search, ChevronDown, ChevronUp,
    Download, RotateCcw, ExternalLink, Lightbulb, BookOpen,
    FlaskConical, Target, ArrowRight
} from "lucide-react";

// ─── Types ───────────────────────────────────────────────────────────────────

interface Paper {
    paper_id: string;
    title: string;
    authors: string[];
    abstract: string;
    published?: string;
    relevance_score: number;
    relevance_explanation: string;
    paper_summary: string;
    key_concepts: string[];
    methodologies: string[];
    data_sources: string[];
    potential_gaps: string[];
    recommendations: string[];
    relevance_level: string;
    error?: string;
}

interface FinalSuggestions {
    top_recommendations: string[];
    research_gaps_to_explore: string[];
    methodologies_to_adopt: string[];
    papers_to_read_first: { id: string; title: string; score: number }[];
}

interface AnalysisResults {
    search_keywords: string[];
    current_research_file: string;
    total_papers: number;
    successful_analyses: number;
    analysis_date: string;
    high_relevance_papers: Paper[];
    medium_relevance_papers: Paper[];
    low_relevance_papers: Paper[];
    failed_analyses: Paper[];
    summary_insights: string[];
    final_suggestions?: FinalSuggestions;
}

type AppState = "form" | "progress" | "results";
type FilterLevel = "all" | "high" | "medium" | "low";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function ScoreBadge({ score }: { score: number }) {
    const color =
        score >= 70
            ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
            : score >= 40
                ? "bg-amber-500/20 text-amber-400 border-amber-500/30"
                : "bg-red-500/20 text-red-400 border-red-500/30";
    return (
        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono border ${color}`}>
            {score}/100
        </span>
    );
}

function LevelBadge({ level }: { level: string }) {
    const config: Record<string, string> = {
        high: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
        medium: "bg-amber-500/15 text-amber-400 border-amber-500/30",
        low: "bg-zinc-700/40 text-zinc-500 border-zinc-700",
    };
    return (
        <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-mono border capitalize ${config[level] ?? "bg-zinc-700 text-zinc-400 border-zinc-600"}`}>
            {level}
        </span>
    );
}

function Tag({ children, color = "zinc" }: { children: React.ReactNode; color?: string }) {
    const colors: Record<string, string> = {
        zinc: "bg-zinc-800 text-zinc-300 border-zinc-700",
        blue: "bg-blue-950/50 text-blue-300 border-blue-800/40",
        purple: "bg-purple-950/50 text-purple-300 border-purple-800/40",
        emerald: "bg-emerald-950/50 text-emerald-300 border-emerald-800/40",
    };
    return (
        <span className={`text-xs px-2 py-0.5 rounded border ${colors[color]}`}>
            {children}
        </span>
    );
}

// ─── PaperCard ────────────────────────────────────────────────────────────────

function PaperCard({ paper }: { paper: Paper }) {
    const [open, setOpen] = useState(false);
    const arxivUrl = `https://arxiv.org/abs/${paper.paper_id}`;

    return (
        <div className="border border-zinc-800 rounded-xl overflow-hidden hover:border-zinc-700 transition-colors duration-200 bg-zinc-900/30">
            {/* Header row */}
            <button
                onClick={() => setOpen((o) => !o)}
                className="w-full text-left px-5 py-4 flex items-start justify-between gap-4 hover:bg-zinc-800/20 transition-colors"
            >
                <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                        <ScoreBadge score={paper.relevance_score} />
                        <LevelBadge level={paper.relevance_level} />
                        {paper.published && (
                            <span className="text-xs text-zinc-600 font-mono">{paper.published}</span>
                        )}
                        {paper.error && (
                            <span className="text-xs text-red-400 font-mono">analysis failed</span>
                        )}
                    </div>
                    <h3 className="text-zinc-100 font-medium leading-snug">{paper.title || paper.paper_id}</h3>
                    <p className="text-zinc-500 text-sm mt-1">
                        {paper.authors?.slice(0, 3).join(", ")}
                        {paper.authors?.length > 3 ? " et al." : ""}
                    </p>
                </div>
                <div className="shrink-0 text-zinc-600 mt-1">
                    {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </div>
            </button>

            {open && (
                <div className="px-5 pb-5 border-t border-zinc-800/60 space-y-5 pt-4">

                    {/* AI Summary */}
                    {paper.paper_summary && (
                        <div>
                            <p className="text-xs font-mono text-zinc-500 mb-1.5 uppercase tracking-wider">
                                📄 Summary
                            </p>
                            <p className="text-zinc-300 text-sm leading-relaxed">{paper.paper_summary}</p>
                        </div>
                    )}

                    {/* Relevance Explanation */}
                    {paper.relevance_explanation && (
                        <div className="bg-zinc-800/40 border border-zinc-700/50 rounded-lg p-3">
                            <p className="text-xs font-mono text-emerald-500 mb-1.5 uppercase tracking-wider">
                                🔗 Relevance to your work
                            </p>
                            <p className="text-zinc-300 text-sm leading-relaxed">{paper.relevance_explanation}</p>
                        </div>
                    )}

                    {/* No AI analysis available — show abstract fallback */}
                    {!paper.paper_summary && !paper.relevance_explanation && paper.abstract && (
                        <div>
                            <p className="text-xs font-mono text-zinc-500 mb-1.5 uppercase tracking-wider">Abstract</p>
                            <p className="text-zinc-400 text-sm leading-relaxed line-clamp-4">{paper.abstract}</p>
                        </div>
                    )}

                    <div className="grid md:grid-cols-2 gap-5">
                        {/* Key Concepts */}
                        {paper.key_concepts?.length > 0 && (
                            <div>
                                <p className="text-xs font-mono text-zinc-500 mb-2 uppercase tracking-wider">Key Concepts</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {paper.key_concepts.slice(0, 8).map((c, i) => <Tag key={i}>{c}</Tag>)}
                                </div>
                            </div>
                        )}

                        {/* Methodologies */}
                        {paper.methodologies?.length > 0 && (
                            <div>
                                <p className="text-xs font-mono text-zinc-500 mb-2 uppercase tracking-wider">Methodologies</p>
                                <div className="flex flex-wrap gap-1.5">
                                    {paper.methodologies.slice(0, 6).map((m, i) => <Tag key={i} color="blue">{m}</Tag>)}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Potential Gaps */}
                    {paper.potential_gaps?.length > 0 && (
                        <div>
                            <p className="text-xs font-mono text-zinc-500 mb-2 uppercase tracking-wider">
                                Gaps this paper addresses
                            </p>
                            <ul className="space-y-1">
                                {paper.potential_gaps.slice(0, 3).map((g, i) => (
                                    <li key={i} className="text-sm text-zinc-400 flex items-start gap-2">
                                        <span className="text-amber-500 mt-0.5 shrink-0">◈</span>
                                        {g}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* Recommendations */}
                    {paper.recommendations?.length > 0 && (
                        <div>
                            <p className="text-xs font-mono text-zinc-500 mb-2 uppercase tracking-wider">
                                How to use in your research
                            </p>
                            <ul className="space-y-1.5">
                                {paper.recommendations.slice(0, 3).map((r, i) => (
                                    <li key={i} className="text-sm text-zinc-400 flex items-start gap-2">
                                        <span className="text-emerald-500 mt-0.5 shrink-0">→</span>
                                        {r}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {/* arXiv link */}
                    {paper.paper_id && (
                        <a
                            href={arxivUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition-colors font-mono"
                        >
                            <ExternalLink className="w-3 h-3" />
                            arxiv.org/abs/{paper.paper_id}
                        </a>
                    )}
                </div>
            )}
        </div>
    );
}

// ─── Final Suggestions Panel ──────────────────────────────────────────────────

function FinalSuggestionsPanel({ data }: { data: FinalSuggestions }) {
    if (
        !data.top_recommendations.length &&
        !data.research_gaps_to_explore.length &&
        !data.methodologies_to_adopt.length &&
        !data.papers_to_read_first.length
    ) return null;

    return (
        <div className="mt-10 border border-emerald-500/20 rounded-2xl bg-emerald-950/10 overflow-hidden">
            <div className="px-6 py-4 border-b border-emerald-500/20 flex items-center gap-2">
                <Lightbulb className="w-4 h-4 text-emerald-400" />
                <h2 className="font-semibold text-emerald-300">Final Suggestions</h2>
                <span className="text-xs text-emerald-600 font-mono ml-1">synthesised from top papers</span>
            </div>

            <div className="p-6 grid md:grid-cols-2 gap-8">

                {/* Papers to read first */}
                {data.papers_to_read_first.length > 0 && (
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <BookOpen className="w-4 h-4 text-zinc-400" />
                            <p className="text-sm font-medium text-zinc-300">Start with these papers</p>
                        </div>
                        <ol className="space-y-2">
                            {data.papers_to_read_first.map((p, i) => (
                                <li key={p.id} className="flex items-start gap-3">
                                    <span className="font-mono text-xs text-zinc-600 mt-0.5 w-4 shrink-0">{i + 1}.</span>
                                    <div className="min-w-0">
                                        <a
                                            href={`https://arxiv.org/abs/${p.id}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-sm text-zinc-300 hover:text-emerald-300 transition-colors line-clamp-2 flex items-start gap-1"
                                        >
                                            {p.title}
                                            <ExternalLink className="w-3 h-3 mt-0.5 shrink-0" />
                                        </a>
                                        <span className="text-xs font-mono text-emerald-600">{p.score}/100</span>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    </div>
                )}

                {/* Top recommendations */}
                {data.top_recommendations.length > 0 && (
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <Target className="w-4 h-4 text-zinc-400" />
                            <p className="text-sm font-medium text-zinc-300">Action items</p>
                        </div>
                        <ul className="space-y-2">
                            {data.top_recommendations.map((r, i) => (
                                <li key={i} className="text-sm text-zinc-400 flex items-start gap-2">
                                    <ArrowRight className="w-3.5 h-3.5 text-emerald-500 mt-0.5 shrink-0" />
                                    {r}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* Research gaps */}
                {data.research_gaps_to_explore.length > 0 && (
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <Search className="w-4 h-4 text-zinc-400" />
                            <p className="text-sm font-medium text-zinc-300">Research gaps to explore</p>
                        </div>
                        <ul className="space-y-2">
                            {data.research_gaps_to_explore.map((g, i) => (
                                <li key={i} className="text-sm text-zinc-400 flex items-start gap-2">
                                    <span className="text-amber-500 mt-0.5 shrink-0">◈</span>
                                    {g}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}

                {/* Methodologies to adopt */}
                {data.methodologies_to_adopt.length > 0 && (
                    <div>
                        <div className="flex items-center gap-2 mb-3">
                            <FlaskConical className="w-4 h-4 text-zinc-400" />
                            <p className="text-sm font-medium text-zinc-300">Methodologies to adopt</p>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {data.methodologies_to_adopt.map((m, i) => (
                                <Tag key={i} color="purple">{m}</Tag>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function AnalyzePage() {
    const [appState, setAppState] = useState<AppState>("form");
    const [keywords, setKeywords] = useState("");
    const [maxPapers, setMaxPapers] = useState(5);
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [progressLog, setProgressLog] = useState<string[]>([]);
    const [results, setResults] = useState<AnalysisResults | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<FilterLevel>("all");
    const [search, setSearch] = useState("");
    const [isApiExhausted, setIsApiExhausted] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const logEndRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [progressLog]);

    const handleFileChange = (file: File | null) => {
        if (!file) return;
        const allowed = [".pdf", ".docx", ".txt", ".md"];
        const ext = "." + file.name.split(".").pop()?.toLowerCase();
        if (!allowed.includes(ext)) {
            alert("Please upload a PDF, DOCX, TXT, or MD file.");
            return;
        }
        setUploadedFile(file);
    };

    const handleDrop = useCallback(
        (e: React.DragEvent) => {
            e.preventDefault();
            setIsDragging(false);
            handleFileChange(e.dataTransfer.files[0] ?? null);
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        []
    );

    const startAnalysis = async () => {
        if (!keywords.trim()) return;
        setAppState("progress");
        setProgressLog([]);
        setError(null);
        setResults(null);

        const formData = new FormData();
        formData.append("keywords", keywords);
        formData.append("max_papers", String(maxPapers));
        if (uploadedFile) formData.append("research_file", uploadedFile);

        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const response = await fetch("/api/analyze", {
                method: "POST",
                body: formData,
                signal: controller.signal,
            });

            if (!response.ok) {
                const err = await response.json().catch(() => ({ detail: "Unknown error" }));
                throw new Error(err.detail || `HTTP ${response.status}`);
            }

            const reader = response.body!.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n");
                buffer = lines.pop() ?? "";

                for (const line of lines) {
                    if (!line.startsWith("data: ")) continue;
                    try {
                        const event = JSON.parse(line.slice(6));
                        if (event.type === "progress" && event.message) {
                            setProgressLog((prev) => [...prev, event.message]);
                        } else if (event.type === "complete" && event.results) {
                            setResults(event.results);
                            setAppState("results");
                            const isExhausted = event.results.failed_analyses?.some((p: any) =>
                                p.error?.includes("402") ||
                                p.error?.includes("429") ||
                                p.error?.toLowerCase().includes("exhausted") ||
                                p.error?.toLowerCase().includes("insufficient balance")
                            );
                            if (isExhausted) setIsApiExhausted(true);
                        } else if (event.type === "error") {
                            setError(event.message ?? "Unknown error");
                            if (
                                event.message?.includes("402") ||
                                event.message?.includes("429") ||
                                event.message?.toLowerCase().includes("exhausted")
                            ) {
                                setIsApiExhausted(true);
                            }
                        }
                    } catch { /* ignore malformed lines */ }
                }
            }
        } catch (err: unknown) {
            if (err instanceof Error && err.name !== "AbortError") {
                setError(err.message);
            }
        }
    };

    const reset = () => {
        abortRef.current?.abort();
        setAppState("form");
        setProgressLog([]);
        setResults(null);
        setError(null);
        setSearch("");
        setFilter("all");
        setIsApiExhausted(false);
    };

    const allPapers = results
        ? [
            ...results.high_relevance_papers,
            ...results.medium_relevance_papers,
            ...results.low_relevance_papers,
            ...results.failed_analyses,
        ]
        : [];

    const filteredPapers = allPapers.filter((p) => {
        const matchesFilter =
            filter === "all" ||
            (filter === "high" && p.relevance_score >= 70) ||
            (filter === "medium" && p.relevance_score >= 40 && p.relevance_score < 70) ||
            (filter === "low" && p.relevance_score < 40);
        const matchesSearch =
            !search ||
            p.title?.toLowerCase().includes(search.toLowerCase()) ||
            p.key_concepts?.some((c) => c.toLowerCase().includes(search.toLowerCase())) ||
            p.relevance_explanation?.toLowerCase().includes(search.toLowerCase());
        return matchesFilter && matchesSearch;
    });

    const downloadJSON = () => {
        if (!results) return;
        const blob = new Blob([JSON.stringify(results, null, 2)], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `archimedes_${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="min-h-screen bg-[#0a0a0b] text-zinc-100">
            {/* Top Bar */}
            <header className="border-b border-zinc-800/60 sticky top-0 z-50 bg-[#0a0a0b]/90 backdrop-blur-sm">
                <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <Link href="/" className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-300 transition-colors text-sm">
                            <ArrowLeft className="w-4 h-4" />
                            Home
                        </Link>
                        <span className="text-zinc-700">|</span>
                        <span className="font-semibold tracking-tight">
                            Archimedes <span className="text-zinc-500 font-mono text-xs">AI</span>
                        </span>
                    </div>
                    {appState !== "form" && (
                        <button
                            onClick={reset}
                            className="flex items-center gap-1.5 text-zinc-500 hover:text-zinc-300 transition-colors text-sm"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            New Analysis
                        </button>
                    )}
                </div>
            </header>

            <main className="max-w-6xl mx-auto px-4 py-10">

                {/* ── FORM ─────────────────────────────────────────────────────── */}
                {appState === "form" && (
                    <div className="max-w-2xl mx-auto">
                        <div className="mb-10 text-center">
                            <div className="inline-flex items-center gap-2 text-xs font-mono text-emerald-500 mb-4 border border-emerald-500/20 px-3 py-1.5 rounded-full bg-emerald-500/5">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                AI-powered arXiv research assistant
                            </div>
                            <h1 className="text-4xl font-bold tracking-tight mb-3">Start your analysis</h1>
                            <p className="text-zinc-500 text-lg">
                                Enter keywords. Upload your research paper (optional). Let Archimedes do the rest.
                            </p>
                        </div>

                        <div className="space-y-5 bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 shadow-2xl">
                            {/* Keywords */}
                            <div>
                                <label className="block text-sm font-medium text-zinc-300 mb-2">
                                    Research Keywords <span className="text-red-400">*</span>
                                </label>
                                <textarea
                                    value={keywords}
                                    onChange={(e) => setKeywords(e.target.value)}
                                    placeholder="talking face, lip sync, diffusion models"
                                    rows={3}
                                    className="w-full bg-zinc-800/60 border border-zinc-700 rounded-lg px-4 py-3 text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-emerald-500/60 focus:ring-1 focus:ring-emerald-500/20 resize-none transition-colors font-mono text-sm"
                                />
                                <p className="text-xs text-zinc-600 mt-1.5">Separate multiple keywords with commas</p>
                            </div>

                            {/* File upload */}
                            <div>
                                <label className="block text-sm font-medium text-zinc-300 mb-2">
                                    Your Research Paper{" "}
                                    <span className="text-zinc-600 font-normal">(optional — for relevance scoring against your work)</span>
                                </label>
                                {uploadedFile ? (
                                    <div className="flex items-center gap-3 px-4 py-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg">
                                        <Upload className="w-4 h-4 text-emerald-500 shrink-0" />
                                        <span className="text-sm text-emerald-300 flex-1 truncate">{uploadedFile.name}</span>
                                        <button onClick={() => setUploadedFile(null)} className="text-zinc-500 hover:text-zinc-300 transition-colors">
                                            <X className="w-4 h-4" />
                                        </button>
                                    </div>
                                ) : (
                                    <div
                                        onDrop={handleDrop}
                                        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                        onDragLeave={() => setIsDragging(false)}
                                        onClick={() => fileInputRef.current?.click()}
                                        className={`border-2 border-dashed rounded-lg px-4 py-8 text-center cursor-pointer transition-colors ${isDragging ? "border-emerald-500/60 bg-emerald-500/5" : "border-zinc-700 hover:border-zinc-600"
                                            }`}
                                    >
                                        <Upload className="w-6 h-6 text-zinc-600 mx-auto mb-2" />
                                        <p className="text-sm text-zinc-500">
                                            Drop your paper here, or{" "}
                                            <span className="text-zinc-300 underline underline-offset-2">browse</span>
                                        </p>
                                        <p className="text-xs text-zinc-700 mt-1">TXT and MD files work best — PDF/DOCX use keyword-only scoring</p>
                                    </div>
                                )}
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept=".pdf,.docx,.txt,.md"
                                    className="hidden"
                                    onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                                />
                            </div>

                            {/* Slider */}
                            <div>
                                <label className="block text-sm font-medium text-zinc-300 mb-2">
                                    Max Papers to Analyze:{" "}
                                    <span className="font-mono text-emerald-400">{maxPapers}</span>
                                </label>
                                <input
                                    type="range" min={5} max={50} step={5} value={maxPapers}
                                    onChange={(e) => setMaxPapers(Number(e.target.value))}
                                    className="w-full accent-emerald-500 cursor-pointer"
                                />
                                <div className="flex justify-between text-xs text-zinc-700 mt-1 font-mono">
                                    <span>5</span><span>50</span>
                                </div>
                            </div>

                            <button
                                onClick={startAnalysis}
                                disabled={!keywords.trim()}
                                className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 disabled:cursor-not-allowed text-white font-semibold rounded-lg px-6 py-3.5 transition-colors flex items-center justify-center gap-2"
                            >
                                <Search className="w-4 h-4" />
                                Run Analysis
                            </button>
                        </div>
                    </div>
                )}

                {/* ── PROGRESS ─────────────────────────────────────────────────── */}
                {appState === "progress" && (
                    <div className="max-w-2xl mx-auto">
                        <div className="mb-6 text-center">
                            <h2 className="text-2xl font-bold mb-2">Analyzing papers…</h2>
                            <p className="text-zinc-500 text-sm font-mono">Keywords: {keywords}</p>
                        </div>

                        <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden shadow-2xl">
                            <div className="flex items-center gap-2 px-4 py-3 border-b border-zinc-800 bg-zinc-900/80">
                                <div className="flex gap-1.5">
                                    {["", "", ""].map((_, i) => <span key={i} className="w-3 h-3 rounded-full bg-zinc-700" />)}
                                </div>
                                <span className="text-xs font-mono text-zinc-500 ml-2">archimedes — analysis.log</span>
                                <div className="ml-auto flex items-center gap-2 text-xs font-mono text-emerald-500">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                    running
                                </div>
                            </div>

                            <div className="p-5 font-mono text-sm min-h-[320px] max-h-[480px] overflow-y-auto">
                                {progressLog.map((msg, i) => (
                                    <div key={i} className="flex gap-3 leading-relaxed mb-1">
                                        <span className="text-emerald-600 shrink-0 select-none">→</span>
                                        <span className="text-emerald-300">{msg}</span>
                                    </div>
                                ))}
                                {!error && (
                                    <div className="flex gap-3 leading-relaxed mt-1 opacity-60">
                                        <span className="text-emerald-600 shrink-0 select-none">→</span>
                                        <span className="text-zinc-500 animate-pulse">▌</span>
                                    </div>
                                )}
                                {error && (
                                    <div className="mt-3 p-3 bg-red-950/40 border border-red-800/40 rounded text-red-400 text-sm">
                                        ✗ Error: {error}
                                    </div>
                                )}
                                <div ref={logEndRef} />
                            </div>
                        </div>

                        {error && (
                            <div className="mt-4 text-center">
                                <button onClick={reset} className="text-sm text-zinc-400 hover:text-zinc-200 underline underline-offset-4 transition-colors">
                                    ← Start over
                                </button>
                            </div>
                        )}
                    </div>
                )}

                {/* ── RESULTS ──────────────────────────────────────────────────── */}
                {appState === "results" && results && (
                    <div>
                        {/* Header */}
                        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4 mb-8">
                            <div>
                                <h2 className="text-3xl font-bold mb-1">Analysis Complete</h2>
                                <p className="text-zinc-500 font-mono text-sm">{results.search_keywords.join(", ")}</p>
                                {results.current_research_file && (
                                    <p className="text-zinc-600 text-xs mt-1 font-mono">
                                        Context: {results.current_research_file}
                                    </p>
                                )}
                            </div>
                            <button
                                onClick={downloadJSON}
                                className="flex items-center gap-2 px-4 py-2.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-300 rounded-lg text-sm transition-colors shrink-0"
                            >
                                <Download className="w-4 h-4" />
                                Export JSON
                            </button>
                        </div>

                        {/* Stats grid */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
                            {[
                                { label: "Total Papers", value: results.total_papers, color: "text-zinc-100" },
                                { label: "High Relevance", value: results.high_relevance_papers.length, color: "text-emerald-400" },
                                { label: "Medium Relevance", value: results.medium_relevance_papers.length, color: "text-amber-400" },
                                { label: "Low / Failed", value: results.low_relevance_papers.length + results.failed_analyses.length, color: "text-zinc-500" },
                            ].map((s) => (
                                <div key={s.label} className="bg-zinc-900/60 border border-zinc-800 rounded-xl p-4">
                                    <div className={`text-3xl font-bold font-mono mb-1 ${s.color}`}>{s.value}</div>
                                    <div className="text-xs text-zinc-600 uppercase tracking-wide">{s.label}</div>
                                </div>
                            ))}
                        </div>

                        {/* Insights */}
                        {results.summary_insights.length > 0 && (
                            <div className="bg-zinc-900/40 border border-zinc-800 rounded-xl p-4 mb-6 space-y-1.5">
                                {results.summary_insights.map((insight, i) => (
                                    <p key={i} className="text-sm text-zinc-400 flex items-start gap-2">
                                        <span className="text-emerald-500 shrink-0">•</span>
                                        {insight}
                                    </p>
                                ))}
                            </div>
                        )}

                        {/* Final Suggestions */}
                        {results.final_suggestions && (
                            <FinalSuggestionsPanel data={results.final_suggestions} />
                        )}

                        {/* Search + Filter */}
                        <div className="flex flex-col sm:flex-row gap-3 mt-10 mb-5">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-600" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Search by title, concept, or relevance explanation…"
                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-4 py-2.5 text-sm text-zinc-100 placeholder-zinc-600 focus:outline-none focus:border-zinc-600 transition-colors"
                                />
                            </div>
                            <div className="flex gap-2 shrink-0">
                                {(["all", "high", "medium", "low"] as FilterLevel[]).map((lvl) => (
                                    <button
                                        key={lvl}
                                        onClick={() => setFilter(lvl)}
                                        className={`px-3 py-2 rounded-lg text-xs font-mono transition-colors capitalize border ${filter === lvl
                                            ? "bg-zinc-700 border-zinc-600 text-zinc-100"
                                            : "border-zinc-800 text-zinc-600 hover:text-zinc-400 hover:border-zinc-700"
                                            }`}
                                    >
                                        {lvl}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <p className="text-xs text-zinc-600 font-mono mb-4">
                            Showing {filteredPapers.length} of {allPapers.length} papers
                        </p>

                        <div className="space-y-3">
                            {filteredPapers.map((paper, i) => (
                                <PaperCard key={paper.paper_id || i} paper={paper} />
                            ))}
                            {filteredPapers.length === 0 && (
                                <div className="text-center py-12 text-zinc-600">
                                    No papers match your filter/search.
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            {/* API Exhausted Modal */}
            {isApiExhausted && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                    <div className="bg-zinc-900 border border-red-500/30 rounded-2xl p-6 max-w-sm w-full shadow-2xl relative">
                        <button onClick={() => setIsApiExhausted(false)} className="absolute top-4 right-4 text-zinc-500 hover:text-zinc-300">
                            <X className="w-5 h-5" />
                        </button>
                        <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center mb-4">
                            <span className="text-red-500 text-xl font-bold">!</span>
                        </div>
                        <h3 className="text-xl font-bold mb-2 text-zinc-100">API Limit Exhausted</h3>
                        <p className="text-zinc-400 text-sm leading-relaxed mb-6">
                            It looks like the AI provider's API limit has been reached or there is insufficient balance. Please check your OpenRouter account or try again later.
                        </p>
                        <button
                            onClick={() => setIsApiExhausted(false)}
                            className="w-full bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium py-2.5 rounded-lg transition-colors"
                        >
                            Got it
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
