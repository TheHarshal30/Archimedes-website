"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnalyzeGate } from "@/components/paywall/analyze-gate";
import { BYOK_STORAGE_KEY, StoredByokConfig } from "@/lib/byok";
import {
    ArrowLeft,
    ChevronDown,
    ChevronUp,
    Download,
    ExternalLink,
    RotateCcw,
    Search,
    Upload,
    X,
} from "lucide-react";

interface Paper {
    paper_id: string;
    title: string;
    authors: string[];
    abstract: string;
    published?: string;
    source: "arxiv" | "openalex";
    citation_count?: number;
    source_label?: string;
    relevance_to_question: number;
    key_entities: {
        input_modality: string;
        output_modality: string;
        representation_used: string;
        model_type: string;
        learning_paradigm: string;
    };
    technical_details: {
        architecture: string;
        loss_functions: string;
        data_representation: string;
    };
    method_summary: string;
    evidence: string;
    limitations: string;
    answer_snippet: string;
    confidence: number;
    not_relevant_reason: string;
    relevance_level: "high" | "medium" | "low";
    error?: string;
}

interface AggregationBucket {
    name: string;
    count: number;
    papers: string[];
}

interface AggregatedInsights {
    representations: AggregationBucket[];
    model_types: AggregationBucket[];
    modality_mappings: AggregationBucket[];
    dominant_patterns: string[];
    long_tail_methods: string[];
    total_relevant: number;
}

interface AnswerRepresentation {
    name: string;
    description: string;
    paper_count: number;
    dominance_score: number;
}

interface SynthesizedAnswer {
    direct_answer: string;
    key_representations: AnswerRepresentation[];
    methodological_patterns: string;
    technical_breakdown: string;
    emerging_trends: string;
    research_gaps: string;
    confidence: number;
}

interface AnalysisResults {
    search_keywords: string[];
    research_question: string;
    current_research_file: string;
    total_papers: number;
    successful_analyses: number;
    relevant_papers: number;
    analysis_date: string;
    high_relevance_papers: Paper[];
    medium_relevance_papers: Paper[];
    low_relevance_papers: Paper[];
    failed_analyses: Paper[];
    summary_insights: string[];
    aggregation: AggregatedInsights;
    answer: SynthesizedAnswer;
    observability: {
        relevance_distribution: {
            high: number;
            medium: number;
            low: number;
        };
        extraction_failures: number;
        json_parse_errors: number;
        answer_confidence: number;
    };
}

type AppState = "form" | "progress" | "results";
type FilterLevel = "all" | "high" | "medium" | "low";
type SourceFilter = "all" | "arxiv" | "openalex";
type SearchSource = "arxiv" | "openalex";

function isQuotaErrorMessage(message?: string | null) {
    const normalized = message?.toLowerCase() ?? "";
    return (
        normalized.includes("402") ||
        normalized.includes("429") ||
        normalized.includes("exhausted") ||
        normalized.includes("insufficient balance") ||
        normalized.includes("quota")
    );
}

function formatAnalysisError(message?: string) {
    if (!message) return null;
    return message.replace(/^OpenRouter AI analysis failed:\s*/i, "").trim() || message;
}

function humanize(value: string) {
    if (!value || value === "unknown") return "Unknown";
    return value;
}

function escapeHtml(value: string) {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

function formatDateLabel(value?: string) {
    if (!value) return "Unknown date";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return new Intl.DateTimeFormat("en-IN", {
        year: "numeric",
        month: "short",
        day: "numeric",
    }).format(date);
}

function ScoreBadge({ score }: { score: number }) {
    const color =
        score >= 70
            ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
            : score >= 40
                ? "bg-amber-500/15 text-amber-300 border-amber-500/30"
                : "bg-zinc-700/30 text-zinc-400 border-zinc-700";

    return (
        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-mono ${color}`}>
            {score}/100
        </span>
    );
}

function SourceBadge({ source }: { source: "arxiv" | "openalex" }) {
    return (
        <span className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-mono uppercase tracking-[0.16em] ${
            source === "openalex"
                ? "border-blue-800/50 bg-blue-950/30 text-blue-200"
                : "border-zinc-700 bg-zinc-900 text-zinc-300"
        }`}>
            {source === "openalex" ? "OpenAlex" : "arXiv"}
        </span>
    );
}

function Tag({ children, tone = "zinc" }: { children: React.ReactNode; tone?: "zinc" | "emerald" | "blue" | "amber" }) {
    const classes = {
        zinc: "border-zinc-700 bg-zinc-900 text-zinc-300",
        emerald: "border-emerald-800/40 bg-emerald-950/20 text-emerald-300",
        blue: "border-blue-800/40 bg-blue-950/20 text-blue-300",
        amber: "border-amber-800/40 bg-amber-950/20 text-amber-300",
    };

    return <span className={`rounded-full border px-2 py-1 text-xs ${classes[tone]}`}>{children}</span>;
}

function SectionCard({
    title,
    eyebrow,
    children,
}: {
    title: string;
    eyebrow?: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950/40 p-5">
            {eyebrow && <p className="mb-2 text-[11px] font-mono uppercase tracking-[0.18em] text-zinc-500">{eyebrow}</p>}
            <h3 className="mb-3 text-lg font-semibold text-zinc-100">{title}</h3>
            {children}
        </section>
    );
}

function BucketList({ buckets }: { buckets: AggregationBucket[] }) {
    if (!buckets.length) {
        return <p className="text-sm text-zinc-500">No stable pattern was extracted for this category.</p>;
    }

    return (
        <div className="space-y-3">
            {buckets.slice(0, 6).map((bucket) => (
                <div key={bucket.name} className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
                    <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium text-zinc-200">{humanize(bucket.name)}</p>
                        <span className="text-xs font-mono text-zinc-500">{bucket.count} paper{bucket.count === 1 ? "" : "s"}</span>
                    </div>
                    {bucket.papers.length > 0 && (
                        <p className="mt-2 text-xs text-zinc-500">Paper IDs: {bucket.papers.join(", ")}</p>
                    )}
                </div>
            ))}
        </div>
    );
}

function DirectAnswerPanel({ answer }: { answer: SynthesizedAnswer }) {
    return (
        <section className="mb-8 overflow-hidden rounded-3xl border border-emerald-500/20 bg-[radial-gradient(circle_at_top_left,_rgba(16,185,129,0.18),_transparent_35%),linear-gradient(135deg,rgba(9,9,11,0.98),rgba(24,24,27,0.95))]">
            <div className="border-b border-emerald-500/20 px-6 py-5 md:px-8">
                <p className="mb-2 text-xs font-mono uppercase tracking-[0.22em] text-emerald-400">Direct Answer</p>
                <h2 className="text-2xl font-semibold text-zinc-50">Query-aware synthesis across the relevant papers</h2>
                <p className="mt-3 max-w-4xl text-[15px] leading-7 text-zinc-200">{answer.direct_answer}</p>
                <p className="mt-3 text-xs font-mono uppercase tracking-[0.18em] text-emerald-500">
                    Confidence {answer.confidence.toFixed(2)}
                </p>
            </div>

            <div className="grid gap-5 p-6 md:grid-cols-2 md:p-8">
                <SectionCard title="Methodological Patterns" eyebrow="Across Papers">
                    <p className="text-[15px] leading-7 text-zinc-300">{answer.methodological_patterns || "No clear methodological pattern emerged from the relevant set."}</p>
                </SectionCard>

                <SectionCard title="Technical Breakdown" eyebrow="Representations and Architectures">
                    <p className="text-[15px] leading-7 text-zinc-300">{answer.technical_breakdown || "Technical evidence was too sparse to produce a detailed breakdown."}</p>
                </SectionCard>

                <SectionCard title="Emerging Trends" eyebrow="Signals">
                    <p className="text-[15px] leading-7 text-zinc-300">{answer.emerging_trends || "No clear emerging trend was extracted beyond the dominant methods."}</p>
                </SectionCard>

                <SectionCard title="Research Gaps" eyebrow="Open Problems">
                    <p className="text-[15px] leading-7 text-zinc-300">{answer.research_gaps || "The current corpus did not expose a strong shared gap."}</p>
                </SectionCard>
            </div>

            {answer.key_representations.length > 0 && (
                <div className="border-t border-zinc-800 px-6 py-6 md:px-8">
                    <p className="mb-4 text-xs font-mono uppercase tracking-[0.18em] text-zinc-500">Key Representations</p>
                    <div className="grid gap-3 md:grid-cols-3">
                        {answer.key_representations.map((item) => (
                            <div key={item.name} className="rounded-2xl border border-zinc-800 bg-zinc-950/50 p-4">
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="text-sm font-semibold text-zinc-100">{humanize(item.name)}</h3>
                                    <span className="text-xs font-mono text-emerald-400">{(item.dominance_score * 100).toFixed(0)}%</span>
                                </div>
                                <p className="mt-2 text-sm leading-6 text-zinc-400">{item.description}</p>
                                <p className="mt-3 text-xs font-mono text-zinc-500">{item.paper_count} relevant paper{item.paper_count === 1 ? "" : "s"}</p>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}

function AggregationPanel({ aggregation, insights }: { aggregation: AggregatedInsights; insights: string[] }) {
    return (
        <div className="mb-8 grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <SectionCard title="Run Diagnostics" eyebrow="Observability">
                <div className="space-y-3">
                    {insights.map((insight, index) => (
                        <p key={index} className="flex items-start gap-3 text-sm leading-6 text-zinc-300">
                            <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                            {insight}
                        </p>
                    ))}
                </div>
            </SectionCard>

            <div className="grid gap-6 md:grid-cols-3">
                <SectionCard title="Representations" eyebrow="Grouped">
                    <BucketList buckets={aggregation.representations} />
                </SectionCard>
                <SectionCard title="Model Types" eyebrow="Grouped">
                    <BucketList buckets={aggregation.model_types} />
                </SectionCard>
                <SectionCard title="Modality Mappings" eyebrow="Grouped">
                    <BucketList buckets={aggregation.modality_mappings} />
                </SectionCard>
            </div>

            <SectionCard title="Dominant Patterns" eyebrow="Summary">
                <div className="space-y-3">
                    {(aggregation.dominant_patterns.length ? aggregation.dominant_patterns : ["No dominant pattern could be extracted."]).map((item, index) => (
                        <p key={index} className="text-sm leading-6 text-zinc-300">{item}</p>
                    ))}
                </div>
            </SectionCard>

            <SectionCard title="Long-tail Methods" eyebrow="Rare Signals">
                <div className="flex flex-wrap gap-2">
                    {(aggregation.long_tail_methods.length ? aggregation.long_tail_methods : ["No long-tail methods detected"]).map((item) => (
                        <Tag key={item} tone="amber">{humanize(item)}</Tag>
                    ))}
                </div>
            </SectionCard>
        </div>
    );
}

function PaperCard({ paper }: { paper: Paper }) {
    const [open, setOpen] = useState(false);
    const paperUrl = paper.source === "openalex" ? `https://openalex.org/${paper.paper_id}` : `https://arxiv.org/abs/${paper.paper_id}`;

    return (
        <article className="overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/30">
            <button
                type="button"
                onClick={() => setOpen((value) => !value)}
                className="w-full px-5 py-5 text-left transition-colors hover:bg-zinc-800/20 md:px-6"
            >
                <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            <ScoreBadge score={paper.relevance_to_question} />
                            <SourceBadge source={paper.source} />
                            <Tag tone={paper.relevance_to_question >= 70 ? "emerald" : paper.relevance_to_question >= 40 ? "amber" : "zinc"}>
                                {paper.relevance_level}
                            </Tag>
                            <Tag tone="blue">confidence {paper.confidence.toFixed(2)}</Tag>
                            {paper.published && <Tag>{paper.published}</Tag>}
                            {paper.error && <Tag tone="amber">analysis failed</Tag>}
                        </div>
                        <h3 className="text-lg font-medium leading-snug text-zinc-100">{paper.title || paper.paper_id}</h3>
                        <p className="mt-2 text-sm text-zinc-500">
                            {paper.authors.slice(0, 4).join(", ")}
                            {paper.authors.length > 4 ? " et al." : ""}
                        </p>
                        <p className="mt-4 text-sm leading-6 text-zinc-300">
                            {paper.answer_snippet !== "unknown" ? paper.answer_snippet : paper.not_relevant_reason || "No query-specific snippet was extracted for this paper."}
                        </p>
                    </div>
                    <div className="mt-1 shrink-0 text-zinc-600">
                        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </div>
                </div>
            </button>

            {open && (
                <div className="border-t border-zinc-800 px-5 pb-6 pt-5 md:px-6">
                    <div className="grid gap-4 md:grid-cols-2">
                        <SectionCard title="Method Summary" eyebrow="Query Conditioned">
                            <p className="text-sm leading-6 text-zinc-300">{humanize(paper.method_summary)}</p>
                        </SectionCard>
                        <SectionCard title="Evidence" eyebrow="Support">
                            <p className="text-sm leading-6 text-zinc-300">{humanize(paper.evidence)}</p>
                        </SectionCard>
                        <SectionCard title="Key Entities" eyebrow="Structured">
                            <div className="flex flex-wrap gap-2">
                                <Tag tone="blue">{humanize(paper.key_entities.input_modality)} input</Tag>
                                <Tag tone="blue">{humanize(paper.key_entities.output_modality)} output</Tag>
                                <Tag tone="emerald">{humanize(paper.key_entities.representation_used)}</Tag>
                                <Tag tone="emerald">{humanize(paper.key_entities.model_type)}</Tag>
                                <Tag tone="amber">{humanize(paper.key_entities.learning_paradigm)}</Tag>
                            </div>
                        </SectionCard>
                        <SectionCard title="Technical Details" eyebrow="Implementation">
                            <div className="space-y-3 text-sm leading-6 text-zinc-300">
                                <p><span className="text-zinc-500">Architecture:</span> {humanize(paper.technical_details.architecture)}</p>
                                <p><span className="text-zinc-500">Loss functions:</span> {humanize(paper.technical_details.loss_functions)}</p>
                                <p><span className="text-zinc-500">Data representation:</span> {humanize(paper.technical_details.data_representation)}</p>
                            </div>
                        </SectionCard>
                    </div>

                    <div className="mt-4 grid gap-4 md:grid-cols-2">
                        <SectionCard title="Limitations" eyebrow="Caveats">
                            <p className="text-sm leading-6 text-zinc-300">{humanize(paper.limitations)}</p>
                        </SectionCard>
                        {paper.error ? (
                            <SectionCard title="Extraction Error" eyebrow="Failure">
                                <p className="text-sm leading-6 text-amber-300">{formatAnalysisError(paper.error)}</p>
                            </SectionCard>
                        ) : (
                            <SectionCard title="Relevance Call" eyebrow="Filter Decision">
                                <p className="text-sm leading-6 text-zinc-300">
                                    {paper.relevance_to_question >= 40
                                        ? "This paper was kept for synthesis because its extracted evidence aligned with the research question."
                                        : humanize(paper.not_relevant_reason)}
                                </p>
                            </SectionCard>
                        )}
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-zinc-800 pt-4">
                        <p className="text-xs font-mono uppercase tracking-[0.2em] text-zinc-600">Source</p>
                        <a
                            href={paperUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-mono text-zinc-400 transition-colors hover:text-zinc-200"
                        >
                            <ExternalLink className="h-3 w-3" />
                            {paper.source === "openalex" ? `${paper.source_label ?? "OpenAlex"} record` : `arxiv.org/abs/${paper.paper_id}`}
                        </a>
                    </div>
                </div>
            )}
        </article>
    );
}

function AnalyzePageInner() {
    const searchParams = useSearchParams();
    const isDemoMode = searchParams.get("demo") === "1";
    const [appState, setAppState] = useState<AppState>("form");
    const [keywords, setKeywords] = useState("");
    const [researchQuestion, setResearchQuestion] = useState("");
    const [maxPapers, setMaxPapers] = useState(10);
    const [selectedSources, setSelectedSources] = useState<SearchSource[]>(["arxiv", "openalex"]);
    const [uploadedFile, setUploadedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [progressLog, setProgressLog] = useState<string[]>([]);
    const [results, setResults] = useState<AnalysisResults | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<FilterLevel>("all");
    const [sourceFilter, setSourceFilter] = useState<SourceFilter>("all");
    const [search, setSearch] = useState("");
    const [isApiExhausted, setIsApiExhausted] = useState(false);
    const [customLlmConfig, setCustomLlmConfig] = useState<StoredByokConfig | null>(null);
    const [isCheckingCustomKey, setIsCheckingCustomKey] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const logEndRef = useRef<HTMLDivElement>(null);
    const abortRef = useRef<AbortController | null>(null);

    useEffect(() => {
        logEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [progressLog]);

    useEffect(() => {
        if (typeof window === "undefined") return;
        try {
            const stored = window.localStorage.getItem(BYOK_STORAGE_KEY);
            if (!stored) return;
            const parsed = JSON.parse(stored) as StoredByokConfig;
            if (parsed?.apiKey && parsed?.baseUrl && parsed?.model) {
                setCustomLlmConfig(parsed);
            }
        } catch {
            window.localStorage.removeItem(BYOK_STORAGE_KEY);
        }
    }, []);

    useEffect(() => {
        if (!customLlmConfig || isDemoMode) return;

        let cancelled = false;
        setIsCheckingCustomKey(true);

        void fetch("/api/verify-llm-key", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                apiKey: customLlmConfig.apiKey,
                baseUrl: customLlmConfig.baseUrl,
                model: customLlmConfig.model,
            }),
        })
            .then(async (response) => {
                if (response.ok || cancelled) return;
                if (typeof window !== "undefined") {
                    window.localStorage.removeItem(BYOK_STORAGE_KEY);
                }
                setCustomLlmConfig(null);
            })
            .catch(() => {
                if (cancelled) return;
            })
            .finally(() => {
                if (!cancelled) setIsCheckingCustomKey(false);
            });

        return () => {
            cancelled = true;
        };
    }, [customLlmConfig, isDemoMode]);

    const handleFileChange = (file: File | null) => {
        if (!file) return;
        const allowed = [".pdf", ".docx", ".txt", ".md"];
        const ext = `.${file.name.split(".").pop()?.toLowerCase()}`;
        if (!allowed.includes(ext)) {
            alert("Please upload a PDF, DOCX, TXT, or MD file.");
            return;
        }
        setUploadedFile(file);
    };

    const toggleSearchSource = (source: SearchSource) => {
        setSelectedSources((prev) =>
            prev.includes(source) ? prev.filter((item) => item !== source) : [...prev, source]
        );
    };

    const startAnalysis = async () => {
        if (!isDemoMode && !customLlmConfig && typeof window !== "undefined") {
            window.location.href = "/checkout?intent=subscribe&source=analyze-form";
            return;
        }

        if (!keywords.trim() || !researchQuestion.trim() || selectedSources.length === 0) return;

        setAppState("progress");
        setProgressLog([]);
        setError(null);
        setResults(null);

        const formData = new FormData();
        formData.append("keywords", keywords);
        formData.append("research_question", researchQuestion);
        formData.append("max_papers", String(maxPapers));
        selectedSources.forEach((source) => formData.append("sources", source));
        if (uploadedFile) formData.append("research_file", uploadedFile);

        const controller = new AbortController();
        abortRef.current = controller;

        try {
            const response = await fetch("/api/analyze", {
                method: "POST",
                body: formData,
                signal: controller.signal,
                headers: customLlmConfig
                    ? {
                        "x-llm-api-key": customLlmConfig.apiKey,
                        "x-llm-base-url": customLlmConfig.baseUrl,
                        "x-llm-model": customLlmConfig.model,
                    }
                    : undefined,
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const reader = response.body?.getReader();
            const decoder = new TextDecoder();
            let buffer = "";

            if (!reader) throw new Error("The response stream was not available.");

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
                            const exhausted = event.results.failed_analyses?.some((paper: Paper) => isQuotaErrorMessage(paper.error));
                            if (exhausted) setIsApiExhausted(true);
                        } else if (event.type === "error") {
                            setError(event.message ?? "Unknown error");
                            if (isQuotaErrorMessage(event.message)) setIsApiExhausted(true);
                            if (customLlmConfig && isQuotaErrorMessage(event.message) && typeof window !== "undefined") {
                                window.localStorage.removeItem(BYOK_STORAGE_KEY);
                                setCustomLlmConfig(null);
                            }
                        }
                    } catch {
                        continue;
                    }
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
        setSourceFilter("all");
        setKeywords("");
        setResearchQuestion("");
        setUploadedFile(null);
        setSelectedSources(["arxiv", "openalex"]);
        setIsApiExhausted(false);
    };

    const allPapers = useMemo(() => {
        if (!results) return [];
        return [
            ...results.high_relevance_papers,
            ...results.medium_relevance_papers,
            ...results.low_relevance_papers,
            ...results.failed_analyses,
        ];
    }, [results]);

    const filteredPapers = useMemo(() => {
        return allPapers.filter((paper) => {
            const matchesFilter =
                filter === "all" ||
                (filter === "high" && paper.relevance_to_question >= 70) ||
                (filter === "medium" && paper.relevance_to_question >= 40 && paper.relevance_to_question < 70) ||
                (filter === "low" && paper.relevance_to_question < 40);
            const matchesSource = sourceFilter === "all" || paper.source === sourceFilter;
            const q = search.toLowerCase();
            const matchesSearch =
                !q ||
                paper.title.toLowerCase().includes(q) ||
                paper.answer_snippet.toLowerCase().includes(q) ||
                paper.method_summary.toLowerCase().includes(q) ||
                paper.key_entities.representation_used.toLowerCase().includes(q) ||
                paper.key_entities.model_type.toLowerCase().includes(q);

            return matchesFilter && matchesSource && matchesSearch;
        });
    }, [allPapers, filter, search, sourceFilter]);

    const downloadAnalysisPdf = () => {
        if (!results || typeof window === "undefined") return;

        const printablePapers = [
            ...results.high_relevance_papers,
            ...results.medium_relevance_papers,
            ...results.low_relevance_papers,
        ];

        const paperSections = printablePapers.length
            ? printablePapers
                .map((paper, index) => `
                    <section class="paper">
                        <div class="paper-meta">
                            <span>#${index + 1}</span>
                            <span>${escapeHtml(paper.source === "openalex" ? "OpenAlex" : "arXiv")}</span>
                            <span>Score ${paper.relevance_to_question}/100</span>
                        </div>
                        <h3>${escapeHtml(paper.title || paper.paper_id)}</h3>
                        <p><strong>Authors:</strong> ${escapeHtml(paper.authors.join(", ") || "Unknown")}</p>
                        <p><strong>Published:</strong> ${escapeHtml(formatDateLabel(paper.published))}</p>
                        <p><strong>Method summary:</strong> ${escapeHtml(humanize(paper.method_summary))}</p>
                        <p><strong>Evidence:</strong> ${escapeHtml(humanize(paper.evidence))}</p>
                        <p><strong>Limitations:</strong> ${escapeHtml(humanize(paper.limitations))}</p>
                    </section>
                `)
                .join("")
            : `<p class="muted">No relevant papers were available to include in the export.</p>`;

        const keyRepresentations = results.answer.key_representations.length
            ? `<ul>${results.answer.key_representations
                .map(
                    (item) =>
                        `<li><strong>${escapeHtml(humanize(item.name))}</strong> - ${escapeHtml(item.description)} (${item.paper_count} paper${item.paper_count === 1 ? "" : "s"})</li>`
                )
                .join("")}</ul>`
            : `<p class="muted">No stable key representations were extracted.</p>`;

        const summaryInsights = results.summary_insights.length
            ? `<ul>${results.summary_insights.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
            : `<p class="muted">No summary insights available.</p>`;

        const printWindow = window.open("", "_blank", "noopener,noreferrer,width=980,height=1200");
        if (!printWindow) return;

        const html = `
            <!doctype html>
            <html>
                <head>
                    <meta charset="utf-8" />
                    <title>Archimedes Analysis Report</title>
                    <style>
                        body {
                            font-family: Georgia, "Times New Roman", serif;
                            color: #111827;
                            margin: 0;
                            background: #f8fafc;
                        }
                        .page {
                            max-width: 860px;
                            margin: 0 auto;
                            background: white;
                            padding: 48px;
                        }
                        h1, h2, h3 {
                            margin: 0 0 12px;
                            line-height: 1.2;
                        }
                        h1 { font-size: 30px; }
                        h2 { font-size: 20px; margin-top: 32px; border-top: 1px solid #e5e7eb; padding-top: 24px; }
                        h3 { font-size: 16px; margin-top: 18px; }
                        p, li {
                            font-size: 14px;
                            line-height: 1.7;
                            margin: 0 0 10px;
                        }
                        ul {
                            margin: 0;
                            padding-left: 20px;
                        }
                        .meta {
                            display: grid;
                            grid-template-columns: repeat(2, minmax(0, 1fr));
                            gap: 12px;
                            margin: 20px 0 28px;
                            padding: 16px;
                            background: #f8fafc;
                            border: 1px solid #e5e7eb;
                        }
                        .meta-item {
                            font-size: 12px;
                            color: #475569;
                            text-transform: uppercase;
                            letter-spacing: 0.08em;
                        }
                        .meta-item strong {
                            display: block;
                            color: #0f172a;
                            font-size: 18px;
                            letter-spacing: normal;
                            text-transform: none;
                            margin-top: 4px;
                        }
                        .paper {
                            break-inside: avoid;
                            border: 1px solid #e5e7eb;
                            padding: 16px 18px;
                            margin-bottom: 14px;
                            border-radius: 10px;
                        }
                        .paper-meta {
                            display: flex;
                            gap: 12px;
                            flex-wrap: wrap;
                            color: #64748b;
                            font-size: 12px;
                            text-transform: uppercase;
                            letter-spacing: 0.08em;
                            margin-bottom: 10px;
                        }
                        .muted {
                            color: #64748b;
                        }
                        @media print {
                            body {
                                background: white;
                            }
                            .page {
                                max-width: none;
                                padding: 0;
                            }
                        }
                    </style>
                </head>
                <body>
                    <main class="page">
                        <h1>Archimedes Analysis Report</h1>
                        <p>${escapeHtml(results.research_question)}</p>
                        <div class="meta">
                            <div class="meta-item">Analysis date<strong>${escapeHtml(formatDateLabel(results.analysis_date))}</strong></div>
                            <div class="meta-item">Keywords<strong>${escapeHtml(results.search_keywords.join(", "))}</strong></div>
                            <div class="meta-item">Relevant papers<strong>${results.relevant_papers}</strong></div>
                            <div class="meta-item">Confidence<strong>${results.answer.confidence.toFixed(2)}</strong></div>
                        </div>

                        <h2>Direct Answer</h2>
                        <p>${escapeHtml(results.answer.direct_answer)}</p>

                        <h2>Methodological Patterns</h2>
                        <p>${escapeHtml(results.answer.methodological_patterns || "No clear methodological pattern emerged.")}</p>

                        <h2>Technical Breakdown</h2>
                        <p>${escapeHtml(results.answer.technical_breakdown || "No detailed technical breakdown was available.")}</p>

                        <h2>Emerging Trends</h2>
                        <p>${escapeHtml(results.answer.emerging_trends || "No strong emerging trend was extracted.")}</p>

                        <h2>Research Gaps</h2>
                        <p>${escapeHtml(results.answer.research_gaps || "No strong research gaps were extracted.")}</p>

                        <h2>Key Representations</h2>
                        ${keyRepresentations}

                        <h2>Run Insights</h2>
                        ${summaryInsights}

                        <h2>Paper-Level Evidence</h2>
                        ${paperSections}
                    </main>
                </body>
            </html>
        `;

        printWindow.document.open();
        printWindow.document.write(html);
        printWindow.document.close();
        printWindow.focus();
        printWindow.onload = () => {
            printWindow.print();
        };
    };

    return (
        <div className="min-h-screen bg-[#0a0a0b] text-zinc-100">
            <header className="sticky top-0 z-50 border-b border-zinc-800/60 bg-[#0a0a0b]/90 backdrop-blur-sm">
                <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
                    <div className="flex items-center gap-4">
                        <Link href="/" className="flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-zinc-300">
                            <ArrowLeft className="h-4 w-4" />
                            Home
                        </Link>
                        <span className="text-zinc-700">|</span>
                        <span className="font-semibold tracking-tight">
                            Archimedes <span className="font-mono text-xs text-zinc-500">v2</span>
                        </span>
                    </div>
                    {appState !== "form" && (
                        <button
                            onClick={reset}
                            className="flex items-center gap-1.5 text-sm text-zinc-500 transition-colors hover:text-zinc-300"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            New Analysis
                        </button>
                    )}
                </div>
            </header>

            <main className="mx-auto max-w-7xl px-4 py-10">
                {appState === "form" && (
                    <div className="mx-auto max-w-3xl">
                        <div className="relative">
                            <div className={`mb-10 text-center ${isDemoMode || customLlmConfig ? "" : "blur-[2px]"}`}>
                                <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/5 px-3 py-1.5 text-xs font-mono text-emerald-500">
                                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                    {isDemoMode ? "Demo access enabled" : customLlmConfig ? "Custom API key verified" : "Query-aware multi-paper reasoning"}
                                </div>
                                <h1 className="mb-3 text-4xl font-bold tracking-tight">Ask a research question</h1>
                                <p className="text-lg text-zinc-500">
                                    {isDemoMode
                                        ? "You are viewing the unlocked demo flow for Archimedes, including the full research analysis experience."
                                        : customLlmConfig
                                            ? `Unlocked with your own provider: ${customLlmConfig.model} via ${customLlmConfig.baseUrl}.${isCheckingCustomKey ? " Rechecking key status..." : ""}`
                                        : "Archimedes now answers questions using structured evidence across papers instead of generic paper summaries."}
                                </p>
                            </div>

                            <div className={`${isDemoMode || customLlmConfig ? "" : "pointer-events-none blur-[3px] select-none"} space-y-5 rounded-3xl border border-zinc-800 bg-zinc-900/50 p-6 shadow-2xl`}>
                                <div>
                                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                                        Keywords <span className="text-red-400">*</span>
                                    </label>
                                    <textarea
                                        value={keywords}
                                        onChange={(event) => setKeywords(event.target.value)}
                                        placeholder="talking face, audio-driven motion, facial animation"
                                        rows={3}
                                        className="w-full resize-none rounded-lg border border-zinc-700 bg-zinc-800/60 px-4 py-3 font-mono text-sm text-zinc-100 placeholder-zinc-600 transition-colors focus:border-emerald-500/60 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
                                    />
                                    <p className="mt-1.5 text-xs text-zinc-600">Separate multiple keywords with commas.</p>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                                        Research Question <span className="text-red-400">*</span>
                                    </label>
                                    <textarea
                                        value={researchQuestion}
                                        onChange={(event) => setResearchQuestion(event.target.value)}
                                        placeholder="What representations are used to convert audio into motion?"
                                        rows={4}
                                        className="w-full resize-none rounded-lg border border-zinc-700 bg-zinc-800/60 px-4 py-3 text-sm text-zinc-100 placeholder-zinc-600 transition-colors focus:border-emerald-500/60 focus:outline-none focus:ring-1 focus:ring-emerald-500/20"
                                    />
                                    <p className="mt-1.5 text-xs text-zinc-600">This question drives extraction, filtering, aggregation, and final answering.</p>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                                        Paper Sources <span className="text-red-400">*</span>
                                    </label>
                                    <div className="flex flex-wrap gap-2">
                                        {(["arxiv", "openalex"] as SearchSource[]).map((source) => {
                                            const active = selectedSources.includes(source);
                                            return (
                                                <button
                                                    key={source}
                                                    type="button"
                                                    onClick={() => toggleSearchSource(source)}
                                                    className={`rounded-lg border px-4 py-2.5 text-sm font-mono uppercase tracking-[0.16em] transition-colors ${
                                                        active
                                                            ? source === "openalex"
                                                                ? "border-blue-700/60 bg-blue-950/30 text-blue-200"
                                                                : "border-zinc-600 bg-zinc-800 text-zinc-100"
                                                            : "border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
                                                    }`}
                                                >
                                                    {source === "arxiv" ? "arXiv" : "OpenAlex"}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                                        Optional Research Context File
                                    </label>
                                    {uploadedFile ? (
                                        <div className="flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-3">
                                            <Upload className="h-4 w-4 shrink-0 text-emerald-500" />
                                            <span className="flex-1 truncate text-sm text-emerald-300">{uploadedFile.name}</span>
                                            <button onClick={() => setUploadedFile(null)} className="text-zinc-500 transition-colors hover:text-zinc-300">
                                                <X className="h-4 w-4" />
                                            </button>
                                        </div>
                                    ) : (
                                        <div
                                            onDrop={(event) => {
                                                event.preventDefault();
                                                setIsDragging(false);
                                                handleFileChange(event.dataTransfer.files[0] ?? null);
                                            }}
                                            onDragOver={(event) => {
                                                event.preventDefault();
                                                setIsDragging(true);
                                            }}
                                            onDragLeave={() => setIsDragging(false)}
                                            onClick={() => fileInputRef.current?.click()}
                                            className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-8 text-center transition-colors ${
                                                isDragging ? "border-emerald-500/60 bg-emerald-500/5" : "border-zinc-700 hover:border-zinc-600"
                                            }`}
                                        >
                                            <Upload className="mx-auto mb-2 h-6 w-6 text-zinc-600" />
                                            <p className="text-sm text-zinc-500">
                                                Drop your file here, or <span className="text-zinc-300 underline underline-offset-2">browse</span>
                                            </p>
                                            <p className="mt-1 text-xs text-zinc-700">TXT and MD provide the strongest context. PDF and DOCX are accepted as metadata hints.</p>
                                        </div>
                                    )}
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        accept=".pdf,.docx,.txt,.md"
                                        className="hidden"
                                        onChange={(event) => handleFileChange(event.target.files?.[0] ?? null)}
                                    />
                                </div>

                                <div>
                                    <label className="mb-2 block text-sm font-medium text-zinc-300">
                                        Max Papers to Analyze: <span className="font-mono text-emerald-400">{maxPapers}</span>
                                    </label>
                                    <input
                                        type="range"
                                        min={5}
                                        max={50}
                                        step={5}
                                        value={maxPapers}
                                        onChange={(event) => setMaxPapers(Number(event.target.value))}
                                        className="w-full cursor-pointer accent-emerald-500"
                                    />
                                </div>

                                <button
                                    onClick={startAnalysis}
                                    disabled={!keywords.trim() || !researchQuestion.trim() || selectedSources.length === 0}
                                    className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-6 py-3.5 font-semibold text-white transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <Search className="h-4 w-4" />
                                    Run Query-aware Analysis
                                </button>
                            </div>

                            {!isDemoMode && !customLlmConfig && <AnalyzeGate />}
                        </div>
                    </div>
                )}

                {appState === "progress" && (
                    <div className="mx-auto max-w-3xl">
                        <div className="mb-6 text-center">
                            <h2 className="mb-2 text-2xl font-bold">Running query-aware pipeline...</h2>
                            <p className="text-sm text-zinc-500">{researchQuestion}</p>
                            <p className="mt-3 text-sm font-medium text-amber-300">
                                We are doing months of work in a few minutes, so sit tight.
                            </p>
                        </div>

                        <div className="overflow-hidden rounded-xl border border-zinc-800 bg-zinc-900 shadow-2xl">
                            <div className="flex items-center gap-2 border-b border-zinc-800 bg-zinc-900/80 px-4 py-3">
                                <div className="flex gap-1.5">
                                    {["a", "b", "c"].map((item) => <span key={item} className="h-3 w-3 rounded-full bg-zinc-700" />)}
                                </div>
                                <span className="ml-2 text-xs font-mono text-zinc-500">archimedes-v2.log</span>
                            </div>

                            <div className="min-h-[320px] max-h-[480px] overflow-y-auto p-5 font-mono text-sm">
                                {progressLog.map((msg, index) => (
                                    <div key={index} className="mb-1 flex gap-3 leading-relaxed">
                                        <span className="shrink-0 text-emerald-600">→</span>
                                        <span className="text-emerald-300">{msg}</span>
                                    </div>
                                ))}
                                {!error && (
                                    <div className="mt-1 flex gap-3 opacity-60">
                                        <span className="shrink-0 text-emerald-600">→</span>
                                        <span className="animate-pulse text-zinc-500">▌</span>
                                    </div>
                                )}
                                {error && (
                                    <div className="mt-4 rounded border border-red-800/40 bg-red-950/30 p-3 text-sm text-red-400">
                                        {error}
                                    </div>
                                )}
                                <div ref={logEndRef} />
                            </div>
                        </div>
                    </div>
                )}

                {appState === "results" && results && (
                    <div>
                        <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                            <div>
                                <h2 className="mb-2 text-3xl font-bold">Analysis Complete</h2>
                                <p className="max-w-4xl text-[15px] leading-7 text-zinc-300">{results.research_question}</p>
                                <p className="mt-2 text-sm font-mono text-zinc-500">{results.search_keywords.join(", ")}</p>
                                {results.current_research_file && (
                                    <p className="mt-1 text-xs font-mono text-zinc-600">Context: {results.current_research_file}</p>
                                )}
                            </div>
                            <div className="space-y-3 md:w-[340px]">
                                <button
                                    onClick={downloadAnalysisPdf}
                                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-semibold text-emerald-200 transition-colors hover:bg-emerald-500/15"
                                >
                                    <Download className="h-4 w-4" />
                                    Download Analysis PDF
                                </button>
                                <div className="grid grid-cols-2 gap-3">
                                    {[
                                    { label: "Retrieved", value: results.total_papers, tone: "text-zinc-100" },
                                    { label: "Relevant", value: results.relevant_papers, tone: "text-emerald-400" },
                                    { label: "Failed", value: results.failed_analyses.length, tone: "text-amber-400" },
                                    { label: "Confidence", value: results.answer.confidence.toFixed(2), tone: "text-blue-300" },
                                    ].map((item) => (
                                        <div key={item.label} className="rounded-xl border border-zinc-800 bg-zinc-900/60 p-4">
                                            <div className={`mb-1 text-2xl font-bold font-mono ${item.tone}`}>{item.value}</div>
                                            <div className="text-xs uppercase tracking-wide text-zinc-600">{item.label}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <DirectAnswerPanel answer={results.answer} />
                        <AggregationPanel aggregation={results.aggregation} insights={results.summary_insights} />

                        <div className="mb-5 mt-10 space-y-3">
                            <div>
                                <h3 className="text-xl font-semibold text-zinc-100">Paper-level evidence</h3>
                                <p className="mt-1 text-sm text-zinc-500">
                                    Search and filter the extracted evidence that fed the final answer.
                                </p>
                            </div>

                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Search by title, representation, model type, or evidence..."
                                    className="w-full rounded-lg border border-zinc-800 bg-zinc-900 py-2.5 pl-9 pr-4 text-sm text-zinc-100 placeholder-zinc-600 transition-colors focus:border-zinc-600 focus:outline-none"
                                />
                            </div>

                            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                <div className="flex flex-wrap gap-2">
                                    {(["all", "high", "medium", "low"] as FilterLevel[]).map((level) => (
                                        <button
                                            key={level}
                                            onClick={() => setFilter(level)}
                                            className={`rounded-lg border px-3 py-2 text-xs font-mono capitalize transition-colors ${
                                                filter === level
                                                    ? "border-zinc-600 bg-zinc-700 text-zinc-100"
                                                    : "border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
                                            }`}
                                        >
                                            {level}
                                        </button>
                                    ))}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    {(["all", "arxiv", "openalex"] as SourceFilter[]).map((source) => (
                                        <button
                                            key={source}
                                            onClick={() => setSourceFilter(source)}
                                            className={`rounded-lg border px-3 py-2 text-xs font-mono uppercase tracking-[0.18em] transition-colors ${
                                                sourceFilter === source
                                                    ? "border-blue-700/60 bg-blue-950/30 text-blue-200"
                                                    : "border-zinc-800 text-zinc-500 hover:border-zinc-700 hover:text-zinc-300"
                                            }`}
                                        >
                                            {source === "all" ? "All Sources" : source}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <p className="mb-4 text-xs font-mono text-zinc-600">
                            Showing {filteredPapers.length} of {allPapers.length} papers
                        </p>

                        <div className="space-y-4">
                            {filteredPapers.map((paper, index) => (
                                <PaperCard key={`${paper.paper_id}-${index}`} paper={paper} />
                            ))}
                            {filteredPapers.length === 0 && (
                                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/40 py-12 text-center text-zinc-500">
                                    No papers match the current filter.
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </main>

            {isApiExhausted && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
                    <div className="relative w-full max-w-sm rounded-2xl border border-red-500/30 bg-zinc-900 p-6 shadow-2xl">
                        <button onClick={() => setIsApiExhausted(false)} className="absolute right-4 top-4 text-zinc-500 hover:text-zinc-300">
                            <X className="h-5 w-5" />
                        </button>
                        <h3 className="mb-2 text-xl font-bold text-zinc-100">API Limit Exhausted</h3>
                        <p className="text-sm leading-relaxed text-zinc-400">
                            OpenRouter appears to have hit a rate limit or quota issue during extraction or answer synthesis.
                        </p>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function AnalyzePage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#0a0a0b] px-4 py-16 text-zinc-100">
                    <div className="mx-auto max-w-3xl rounded-3xl border border-zinc-800 bg-zinc-900/50 p-8 text-center shadow-2xl">
                        <p className="text-sm font-mono uppercase tracking-[0.18em] text-zinc-500">Archimedes</p>
                        <h1 className="mt-3 text-3xl font-semibold tracking-tight">Loading analysis workspace...</h1>
                        <p className="mt-3 text-sm leading-7 text-zinc-400">
                            Preparing the research interface and your access state.
                        </p>
                    </div>
                </div>
            }
        >
            <AnalyzePageInner />
        </Suspense>
    );
}
