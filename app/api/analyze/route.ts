import { NextRequest } from "next/server";
import { normalizeBaseUrl } from "@/lib/byok";

export const dynamic = "force-dynamic";

interface ResearchPaper {
    id: string;
    title: string;
    abstract: string;
    authors: string[];
    categories: string[];
    published: string;
    source: "arxiv" | "openalex";
    citation_count?: number;
    source_label?: string;
}

interface QueryExtractionResult {
    paper_id: string;
    title: string;
    authors: string[];
    abstract: string;
    published: string;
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

type SearchSource = "arxiv" | "openalex";

const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MODELS = ["nvidia/nemotron-3-super-120b-a12b:free"];
const UNKNOWN = "unknown";
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function searchArxiv(keywords: string[], maxResults: number): Promise<ResearchPaper[]> {
    const query = keywords.map((keyword) => `all:"${keyword}"`).join(" AND ");
    const params = new URLSearchParams({
        search_query: query,
        start: "0",
        max_results: String(maxResults),
        sortBy: "relevance",
        sortOrder: "descending",
    });

    const url = `https://export.arxiv.org/api/query?${params.toString()}`;
    let lastErr: Error = new Error("arXiv search failed");

    for (let attempt = 0; attempt < 3; attempt++) {
        try {
            const res = await fetch(url, {
                headers: { "User-Agent": "Archimedes-Research-Assistant/2.0" },
                signal: AbortSignal.timeout(45_000),
            });

            if (!res.ok) throw new Error(`arXiv API error: ${res.status} ${res.statusText}`);
            const xml = await res.text();
            return parseArxivAtom(xml);
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            const isTimeout = message.toLowerCase().includes("timeout") || message.toLowerCase().includes("aborted");
            lastErr = new Error(
                isTimeout
                    ? "arXiv request timed out while searching. Please try again, reduce the paper count, or use fewer keywords."
                    : message
            );

            if (attempt < 2) {
                await sleep(1500 * (attempt + 1));
            }
        }
    }

    throw lastErr;
}

function parseArxivAtom(xml: string): ResearchPaper[] {
    const papers: ResearchPaper[] = [];
    const entries = xml.match(/<entry>[\s\S]*?<\/entry>/g) ?? [];

    for (const entry of entries) {
        const rawId =
            entry.match(/<id>\s*https?:\/\/arxiv\.org\/abs\/([^\s<]+)\s*<\/id>/)?.[1] ?? "";
        const id = rawId.replace(/v\d+$/, "").trim();
        if (!id) continue;

        const title = clean(entry.match(/<title>([\s\S]*?)<\/title>/)?.[1] ?? "");
        const abstract = clean(entry.match(/<summary>([\s\S]*?)<\/summary>/)?.[1] ?? "");
        const authorMatches = [...entry.matchAll(/<author>\s*<name>([\s\S]*?)<\/name>/g)];
        const authors = authorMatches.map((match) => match[1].trim()).filter(Boolean);
        const categoryMatches = [...entry.matchAll(/term="([^"]+)"/g)];
        const categories = categoryMatches.map((match) => match[1]);
        const published = entry.match(/<published>(.*?)<\/published>/)?.[1]?.slice(0, 10) ?? "";

        papers.push({
            id,
            title,
            abstract,
            authors,
            categories,
            published,
            source: "arxiv",
            source_label: "arXiv",
        });
    }

    return papers;
}

function clean(text: string): string {
    return text.replace(/\s+/g, " ").replace(/<[^>]+>/g, "").trim();
}

function reconstructOpenAlexAbstract(abstractIndex?: Record<string, number[]>): string {
    if (!abstractIndex) return "";
    const positions = Object.entries(abstractIndex).flatMap(([word, indexes]) =>
        indexes.map((index) => ({ index, word }))
    );

    return positions
        .sort((a, b) => a.index - b.index)
        .map((item) => item.word)
        .join(" ")
        .trim();
}

async function searchOpenAlex(
    keywords: string[],
    maxResults: number,
    apiKey?: string
): Promise<ResearchPaper[]> {
    const today = new Date();
    const fromDate = new Date(Date.UTC(today.getUTCFullYear() - 2, today.getUTCMonth(), today.getUTCDate()))
        .toISOString()
        .slice(0, 10);

    const params = new URLSearchParams({
        search: keywords.join(" "),
        filter: `from_publication_date:${fromDate},cited_by_count:>0`,
        sort: "cited_by_count:desc",
        "per-page": String(Math.min(maxResults, 10)),
        select: [
            "id",
            "display_name",
            "abstract_inverted_index",
            "publication_date",
            "publication_year",
            "cited_by_count",
            "authorships",
            "concepts",
            "primary_location",
        ].join(","),
    });

    if (apiKey) params.set("api_key", apiKey);

    const res = await fetch(`https://api.openalex.org/works?${params.toString()}`, {
        headers: { "User-Agent": "Archimedes-Research-Assistant/2.0" },
        signal: AbortSignal.timeout(30_000),
    });

    if (!res.ok) throw new Error(`OpenAlex API error: ${res.status} ${res.statusText}`);
    const data = await res.json();
    const results = Array.isArray(data?.results) ? data.results : [];

    return results
        .map((work: any) => {
            const authors = Array.isArray(work?.authorships)
                ? work.authorships
                    .map((authorship: any) => authorship?.author?.display_name)
                    .filter((name: unknown) => typeof name === "string")
                : [];
            const categories = Array.isArray(work?.concepts)
                ? work.concepts
                    .map((concept: any) => concept?.display_name)
                    .filter((name: unknown) => typeof name === "string")
                    .slice(0, 6)
                : [];
            const abstract = reconstructOpenAlexAbstract(work?.abstract_inverted_index);
            const rawId = typeof work?.id === "string" ? work.id.split("/").pop() : "";
            const sourceLabel = work?.primary_location?.source?.display_name;

            return {
                id: rawId || work?.display_name || crypto.randomUUID(),
                title: typeof work?.display_name === "string" ? work.display_name : "",
                abstract,
                authors,
                categories,
                published:
                    typeof work?.publication_date === "string"
                        ? work.publication_date.slice(0, 10)
                        : String(work?.publication_year ?? ""),
                source: "openalex" as const,
                citation_count: Number(work?.cited_by_count) || 0,
                source_label: typeof sourceLabel === "string" && sourceLabel.trim() ? sourceLabel : "OpenAlex",
            } satisfies ResearchPaper;
        })
        .filter((paper: ResearchPaper) => paper.title && paper.published);
}

function dedupePapers(papers: ResearchPaper[]): ResearchPaper[] {
    const seen = new Set<string>();
    const deduped: ResearchPaper[] = [];

    for (const paper of papers) {
        const key = `${paper.title.toLowerCase().trim()}::${paper.published}`;
        if (seen.has(key)) continue;
        seen.add(key);
        deduped.push(paper);
    }

    return deduped;
}

function sourceKey(paper: ResearchPaper) {
    return `${paper.title.toLowerCase().trim()}::${paper.published}`;
}

function allocateSourceTargets(selectedSources: SearchSource[], maxPapers: number) {
    if (selectedSources.length === 1) {
        return {
            arxiv: selectedSources.includes("arxiv") ? maxPapers : 0,
            openalex: selectedSources.includes("openalex") ? maxPapers : 0,
        };
    }

    return {
        arxiv: Math.ceil(maxPapers / 2),
        openalex: Math.floor(maxPapers / 2),
    };
}

function combinePapersWithTargets(
    arxivPapers: ResearchPaper[],
    openAlexPapers: ResearchPaper[],
    targets: { arxiv: number; openalex: number },
    maxPapers: number
) {
    const selected: ResearchPaper[] = [];
    const seen = new Set<string>();

    const addPapers = (papers: ResearchPaper[], limit: number) => {
        let added = 0;
        for (const paper of papers) {
            if (added >= limit || selected.length >= maxPapers) break;
            const key = sourceKey(paper);
            if (seen.has(key)) continue;
            seen.add(key);
            selected.push(paper);
            added++;
        }
    };

    addPapers(arxivPapers, targets.arxiv);
    addPapers(openAlexPapers, targets.openalex);

    for (const paper of [...arxivPapers, ...openAlexPapers]) {
        if (selected.length >= maxPapers) break;
        const key = sourceKey(paper);
        if (seen.has(key)) continue;
        seen.add(key);
        selected.push(paper);
    }

    return selected;
}

interface LlmConfig {
    apiKey: string;
    baseUrl?: string;
    model?: string;
}

function buildLlmTargets(config: LlmConfig) {
    if (config.baseUrl && config.model) {
        return [
            {
                url: `${normalizeBaseUrl(config.baseUrl)}/chat/completions`,
                model: config.model,
                headers: {
                    Authorization: `Bearer ${config.apiKey}`,
                    "Content-Type": "application/json",
                },
            },
        ];
    }

    return MODELS.map((model) => ({
        url: OPENROUTER_URL,
        model,
        headers: {
            Authorization: `Bearer ${config.apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://archimedes-ai.app",
            "X-Title": "Archimedes AI Research Assistant",
        },
    }));
}

async function callLLM(prompt: string, config: LlmConfig, maxTokens = 1600): Promise<string> {
    let lastErr: Error = new Error("No models available");
    const failureReasons: string[] = [];
    const targets = buildLlmTargets(config);

    for (const target of targets) {
        for (let attempt = 0; attempt < 2; attempt++) {
            try {
                const res = await fetch(target.url, {
                    method: "POST",
                    headers: target.headers,
                    body: JSON.stringify({
                        model: target.model,
                        messages: [{ role: "user", content: prompt }],
                        temperature: 0.1,
                        max_tokens: maxTokens,
                        response_format: { type: "json_object" },
                    }),
                    signal: AbortSignal.timeout(60_000),
                });

                if (res.status === 429 || res.status === 502 || res.status === 503) {
                    const body = await res.text().catch(() => "");
                    failureReasons.push(`${target.model} -> ${res.status}${body ? `: ${body.slice(0, 120)}` : ""}`);
                    await sleep(res.status === 429 ? 3000 * (attempt + 1) : 1000);
                    break;
                }

                if (!res.ok) {
                    const body = await res.text().catch(() => "");
                    if (res.status === 404 || res.status === 400) {
                        failureReasons.push(`${target.model} -> ${res.status}${body ? `: ${body.slice(0, 120)}` : ""}`);
                        break;
                    }
                    throw new Error(`LLM provider ${res.status}: ${body.slice(0, 150)}`);
                }

                const data = await res.json();
                const content: string = data.choices?.[0]?.message?.content ?? "";
                return content
                    .replace(/<think>[\s\S]*?<\/think>/g, "")
                    .replace(/<reasoning>[\s\S]*?<\/reasoning>/g, "")
                    .trim();
            } catch (err) {
                lastErr = err instanceof Error ? err : new Error(String(err));
                failureReasons.push(`${target.model} -> ${lastErr.message.slice(0, 150)}`);
                if (attempt === 0) await sleep(1000);
            }
        }
    }

    if (failureReasons.length > 0) {
        throw new Error(`No models available. Attempts: ${failureReasons.join(" | ")}`);
    }

    throw lastErr;
}

function normalizeAnalysisError(err: unknown): string {
    const message = (err instanceof Error ? err.message : String(err)).trim();
    const lower = message.toLowerCase();

    if (!message) return "AI analysis failed: no detailed error message was returned";
    if (lower.includes("openrouter") || lower.includes("llm provider")) return message;
    if (lower.includes("no models available")) {
        return `AI analysis failed: no configured models were available for this request (${message})`;
    }
    if (lower.includes("no json object in model response")) {
        return "AI analysis failed: the model returned an invalid response format";
    }
    if (lower.includes("unexpected end of json input") || lower.includes("json")) {
        return "AI analysis failed: the model returned malformed JSON";
    }
    if (lower.includes("429") || lower.includes("rate limit")) {
        return `AI analysis failed: rate limit reached (${message})`;
    }
    if (lower.includes("402") || lower.includes("insufficient balance") || lower.includes("exhausted")) {
        return `AI analysis failed: insufficient balance or quota exhausted (${message})`;
    }
    if (lower.includes("timeout")) {
        return "AI analysis failed: request timed out";
    }

    return `AI analysis failed: ${message}`;
}

function extractJsonObject(raw: string): Record<string, unknown> {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error("No JSON object in model response");
    return JSON.parse(jsonMatch[0]) as Record<string, unknown>;
}

function clampPercent(value: unknown) {
    return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

function clampConfidence(value: unknown) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) return 0;
    return Math.max(0, Math.min(1, numeric));
}

function normalizeString(value: unknown) {
    return typeof value === "string" && value.trim() ? value.trim() : UNKNOWN;
}

function normalizeArray(value: unknown) {
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

function sanitizeExtraction(parsed: Record<string, unknown>, paper: ResearchPaper): QueryExtractionResult {
    const relevance = clampPercent(parsed.relevance_to_question);

    return {
        paper_id: paper.id,
        title: paper.title,
        authors: paper.authors,
        abstract: paper.abstract,
        published: paper.published,
        source: paper.source,
        citation_count: paper.citation_count,
        source_label: paper.source_label,
        relevance_to_question: relevance,
        key_entities: {
            input_modality: normalizeString((parsed.key_entities as any)?.input_modality),
            output_modality: normalizeString((parsed.key_entities as any)?.output_modality),
            representation_used: normalizeString((parsed.key_entities as any)?.representation_used),
            model_type: normalizeString((parsed.key_entities as any)?.model_type),
            learning_paradigm: normalizeString((parsed.key_entities as any)?.learning_paradigm),
        },
        technical_details: {
            architecture: normalizeString((parsed.technical_details as any)?.architecture),
            loss_functions: normalizeString((parsed.technical_details as any)?.loss_functions),
            data_representation: normalizeString((parsed.technical_details as any)?.data_representation),
        },
        method_summary: normalizeString(parsed.method_summary),
        evidence: normalizeString(parsed.evidence),
        limitations: normalizeString(parsed.limitations),
        answer_snippet: normalizeString(parsed.answer_snippet),
        confidence: clampConfidence(parsed.confidence),
        not_relevant_reason: relevance < 30 ? normalizeString(parsed.not_relevant_reason) : "",
        relevance_level: relevance >= 70 ? "high" : relevance >= 40 ? "medium" : "low",
    };
}

async function analyzePaper(
    paper: ResearchPaper,
    researchQuestion: string,
    researchContext: string,
    llmConfig: LlmConfig
): Promise<QueryExtractionResult> {
    let rawResponse = "";

    const prompt = `You are Archimedes, a query-conditioned multi-paper reasoning engine.

Your task is NOT to produce a generic paper summary.
Your task is to extract ONLY the information needed to answer the research question.

RESEARCH QUESTION:
${researchQuestion}

OPTIONAL RESEARCH CONTEXT:
${researchContext.slice(0, 4000)}

PAPER:
Title: ${paper.title}
Authors: ${paper.authors.slice(0, 6).join(", ")}${paper.authors.length > 6 ? " et al." : ""}
Published: ${paper.published}
Categories: ${paper.categories.slice(0, 6).join(", ")}
Source: ${paper.source === "arxiv" ? "arXiv preprint" : `OpenAlex indexed paper${paper.citation_count ? ` with ${paper.citation_count} citations` : ""}`}
Paper ID: ${paper.id}

Abstract:
${paper.abstract.slice(0, 3000)}

Return ONLY valid JSON with this exact schema:
{
  "paper_id": "${paper.id}",
  "title": "${paper.title.replace(/"/g, '\\"')}",
  "relevance_to_question": 0,
  "key_entities": {
    "input_modality": "unknown",
    "output_modality": "unknown",
    "representation_used": "unknown",
    "model_type": "unknown",
    "learning_paradigm": "unknown"
  },
  "technical_details": {
    "architecture": "unknown",
    "loss_functions": "unknown",
    "data_representation": "unknown"
  },
  "method_summary": "unknown",
  "evidence": "unknown",
  "limitations": "unknown",
  "answer_snippet": "unknown",
  "confidence": 0,
  "not_relevant_reason": ""
}

Rules:
- Extract ONLY information relevant to answering the research question.
- DO NOT summarize the whole paper.
- Prefer concrete technical terms like 3DMM coefficients, landmarks, mel-spectrograms, latent diffusion codes.
- If a field is unknown, set it to "unknown".
- If the paper is irrelevant, set relevance_to_question below 30 and explain why in not_relevant_reason.
- If the paper is somewhat related but weak evidence, still keep the extraction tightly tied to the question.
- evidence must mention the concrete paper evidence that supports the answer_snippet.
- answer_snippet should be 1-2 sentences that directly help answer the research question.
- Output JSON only. No markdown. No extra commentary.`;

    try {
        rawResponse = await callLLM(prompt, llmConfig, 1400);
        const parsed = extractJsonObject(rawResponse);
        return sanitizeExtraction(parsed, paper);
    } catch (err) {
        const normalizedError = normalizeAnalysisError(err);
        const rawExcerpt = rawResponse ? rawResponse.replace(/\s+/g, " ").trim().slice(0, 300) : "";
        const finalError = rawExcerpt &&
            (normalizedError.includes("invalid response format") || normalizedError.includes("malformed JSON"))
            ? `${normalizedError}. Raw model output excerpt: ${rawExcerpt}`
            : normalizedError;

        return {
            paper_id: paper.id,
            title: paper.title,
            authors: paper.authors,
            abstract: paper.abstract,
            published: paper.published,
            source: paper.source,
            citation_count: paper.citation_count,
            source_label: paper.source_label,
            relevance_to_question: 0,
            key_entities: {
                input_modality: UNKNOWN,
                output_modality: UNKNOWN,
                representation_used: UNKNOWN,
                model_type: UNKNOWN,
                learning_paradigm: UNKNOWN,
            },
            technical_details: {
                architecture: UNKNOWN,
                loss_functions: UNKNOWN,
                data_representation: UNKNOWN,
            },
            method_summary: UNKNOWN,
            evidence: UNKNOWN,
            limitations: UNKNOWN,
            answer_snippet: UNKNOWN,
            confidence: 0,
            not_relevant_reason: UNKNOWN,
            relevance_level: "low",
            error: finalError,
        };
    }
}

function buildBuckets(values: Array<{ label: string; paperId: string }>): AggregationBucket[] {
    const buckets = new Map<string, Set<string>>();

    for (const value of values) {
        const label = value.label.trim() || UNKNOWN;
        if (!buckets.has(label)) buckets.set(label, new Set<string>());
        buckets.get(label)?.add(value.paperId);
    }

    return [...buckets.entries()]
        .map(([name, paperSet]) => ({
            name,
            count: paperSet.size,
            papers: [...paperSet],
        }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

function aggregateInsights(results: QueryExtractionResult[]): AggregatedInsights {
    const representations = buildBuckets(
        results.map((result) => ({
            label: result.key_entities.representation_used,
            paperId: result.paper_id,
        }))
    );
    const modelTypes = buildBuckets(
        results.map((result) => ({
            label: result.key_entities.model_type,
            paperId: result.paper_id,
        }))
    );
    const modalityMappings = buildBuckets(
        results.map((result) => ({
            label: `${result.key_entities.input_modality} -> ${result.key_entities.output_modality}`,
            paperId: result.paper_id,
        }))
    );

    const dominantPatterns = [
        representations[0] ? `${representations[0].name} is the dominant representation (${representations[0].count}/${results.length} relevant papers).` : "",
        modelTypes[0] ? `${modelTypes[0].name} is the most common model family.` : "",
        modalityMappings[0] ? `${modalityMappings[0].name} is the most common modality mapping.` : "",
    ].filter(Boolean);

    const longTailMethods = [
        ...representations.filter((bucket) => bucket.count === 1).map((bucket) => bucket.name),
        ...modelTypes.filter((bucket) => bucket.count === 1).map((bucket) => bucket.name),
    ]
        .filter((value, index, array) => value !== UNKNOWN && array.indexOf(value) === index)
        .slice(0, 8);

    return {
        representations,
        model_types: modelTypes,
        modality_mappings: modalityMappings,
        dominant_patterns: dominantPatterns,
        long_tail_methods: longTailMethods,
        total_relevant: results.length,
    };
}

async function generateAnswer(
    aggregated: AggregatedInsights,
    results: QueryExtractionResult[],
    researchQuestion: string,
    llmConfig: LlmConfig
): Promise<SynthesizedAnswer> {
    if (!results.length) {
        return {
            direct_answer: "Insufficient evidence to answer the research question.",
            key_representations: [],
            methodological_patterns: "",
            technical_breakdown: "",
            emerging_trends: "",
            research_gaps: "",
            confidence: 0,
        };
    }

    const structuredInput = {
        research_question: researchQuestion,
        total_relevant: aggregated.total_relevant,
        aggregation: aggregated,
        evidence: results.map((result) => ({
            paper_id: result.paper_id,
            relevance_to_question: result.relevance_to_question,
            representation_used: result.key_entities.representation_used,
            model_type: result.key_entities.model_type,
            modality_mapping: `${result.key_entities.input_modality} -> ${result.key_entities.output_modality}`,
            learning_paradigm: result.key_entities.learning_paradigm,
            architecture: result.technical_details.architecture,
            loss_functions: result.technical_details.loss_functions,
            data_representation: result.technical_details.data_representation,
            answer_snippet: result.answer_snippet,
            evidence: result.evidence,
            limitations: result.limitations,
            confidence: result.confidence,
        })),
    };

    const prompt = `You are Archimedes, a query-aware multi-document reasoning engine.

Use ONLY the JSON evidence below. Do not invent methods, trends, or representations.
Do NOT list papers individually in the direct answer.
You must synthesize dominant patterns, rare methods, and research gaps across papers.

INPUT JSON:
${JSON.stringify(structuredInput)}

Return ONLY valid JSON:
{
  "direct_answer": "string",
  "key_representations": [
    {
      "name": "string",
      "description": "string",
      "paper_count": 0,
      "dominance_score": 0
    }
  ],
  "methodological_patterns": "string",
  "technical_breakdown": "string",
  "emerging_trends": "string",
  "research_gaps": "string",
  "confidence": 0
}

Requirements:
- direct_answer must answer the research question directly.
- key_representations must reflect the aggregated counts and use dominance_score = paper_count / total_relevant.
- Identify dominant vs rare approaches.
- If all relevant papers use the same method family, explicitly state low methodological diversity.
- If evidence is weak, lower confidence instead of guessing.
- JSON only.`;

    try {
        const raw = await callLLM(prompt, llmConfig, 1600);
        const parsed = extractJsonObject(raw);
        const keyRepresentations = Array.isArray(parsed.key_representations)
            ? parsed.key_representations
                .map((item) => {
                    const name = normalizeString((item as any)?.name);
                    const paperCount = Math.max(0, Math.round(Number((item as any)?.paper_count) || 0));
                    const dominanceScore = aggregated.total_relevant > 0
                        ? Math.max(0, Math.min(1, paperCount / aggregated.total_relevant))
                        : 0;

                    return {
                        name,
                        description: normalizeString((item as any)?.description),
                        paper_count: paperCount,
                        dominance_score: dominanceScore,
                    };
                })
                .filter((item) => item.name !== UNKNOWN)
            : [];

        return {
            direct_answer: typeof parsed.direct_answer === "string"
                ? parsed.direct_answer
                : "Insufficient evidence to answer the research question.",
            key_representations: keyRepresentations,
            methodological_patterns: typeof parsed.methodological_patterns === "string" ? parsed.methodological_patterns : "",
            technical_breakdown: typeof parsed.technical_breakdown === "string" ? parsed.technical_breakdown : "",
            emerging_trends: typeof parsed.emerging_trends === "string" ? parsed.emerging_trends : "",
            research_gaps: typeof parsed.research_gaps === "string" ? parsed.research_gaps : "",
            confidence: clampConfidence(parsed.confidence),
        };
    } catch {
        const topRepresentations = aggregated.representations.slice(0, 3).map((bucket) => ({
            name: bucket.name,
            description: `${bucket.name} appears in ${bucket.count} relevant paper${bucket.count === 1 ? "" : "s"}.`,
            paper_count: bucket.count,
            dominance_score: aggregated.total_relevant > 0 ? bucket.count / aggregated.total_relevant : 0,
        }));

        return {
            direct_answer: topRepresentations.length
                ? `Across the relevant papers, the most common representations are ${topRepresentations.map((item) => item.name).join(", ")}.`
                : "Insufficient evidence to answer the research question.",
            key_representations: topRepresentations,
            methodological_patterns: aggregated.dominant_patterns.join(" "),
            technical_breakdown: results.slice(0, 3).map((result) => result.answer_snippet).filter((text) => text !== UNKNOWN).join(" "),
            emerging_trends: aggregated.long_tail_methods.length
                ? `Rare methods include ${aggregated.long_tail_methods.join(", ")}.`
                : "",
            research_gaps: results.map((result) => result.limitations).filter((text) => text !== UNKNOWN).slice(0, 3).join(" "),
            confidence: Math.min(0.6, average(results.map((result) => result.confidence))),
        };
    }
}

function average(values: number[]) {
    if (!values.length) return 0;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

async function extractFileContext(file: File): Promise<string> {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "txt" || ext === "md") {
        const text = await file.text();
        return text.slice(0, 5000).trim();
    }

    return `Research context from "${file.name}" (${ext?.toUpperCase()} — plain text extraction not available in browser mode).`;
}

function buildReport(params: {
    keywords: string[];
    researchQuestion: string;
    fileName: string;
    results: QueryExtractionResult[];
    filtered: QueryExtractionResult[];
    aggregated: AggregatedInsights;
    answer: SynthesizedAnswer;
}) {
    const { keywords, researchQuestion, fileName, results, filtered, aggregated, answer } = params;
    const high = results.filter((result) => !result.error && result.relevance_to_question >= 70);
    const medium = results.filter((result) => !result.error && result.relevance_to_question >= 40 && result.relevance_to_question < 70);
    const low = results.filter((result) => !result.error && result.relevance_to_question < 40);
    const failed = results.filter((result) => !!result.error);
    const relevanceDistribution = {
        high: high.length,
        medium: medium.length,
        low: low.length,
    };

    const summaryInsights = [
        `${filtered.length} of ${results.length} papers met the relevance threshold for query-aware synthesis.`,
        aggregated.representations[0]
            ? `Most common representation: ${aggregated.representations[0].name} (${aggregated.representations[0].count}/${Math.max(filtered.length, 1)} relevant papers).`
            : "No dominant representation could be extracted from the relevant set.",
        aggregated.model_types[0]
            ? `Most common model family: ${aggregated.model_types[0].name}.`
            : "No dominant model family could be extracted from the relevant set.",
        aggregated.modality_mappings[0]
            ? `Primary modality mapping: ${aggregated.modality_mappings[0].name}.`
            : "No stable modality mapping emerged from the evidence.",
        failed.length ? `${failed.length} papers failed extraction and were skipped during synthesis.` : "All retrieved papers were processed without extraction failure.",
    ];

    return {
        search_keywords: keywords,
        research_question: researchQuestion,
        current_research_file: fileName,
        total_papers: results.length,
        successful_analyses: results.length - failed.length,
        relevant_papers: filtered.length,
        analysis_date: new Date().toISOString(),
        high_relevance_papers: high,
        medium_relevance_papers: medium,
        low_relevance_papers: low,
        failed_analyses: failed,
        summary_insights: summaryInsights,
        relevance_distribution: relevanceDistribution,
        aggregation: aggregated,
        answer,
        observability: {
            relevance_distribution: relevanceDistribution,
            extraction_failures: failed.length,
            json_parse_errors: failed.filter((result) => result.error?.toLowerCase().includes("json")).length,
            answer_confidence: answer.confidence,
        },
    };
}

export async function POST(req: NextRequest) {
    const encoder = new TextEncoder();

    function makeStream(fn: (send: (data: object) => void) => Promise<void>): Response {
        const stream = new ReadableStream({
            async start(controller) {
                const send = (data: object) => {
                    try {
                        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
                    } catch {
                        return;
                    }
                };

                try {
                    await fn(send);
                } finally {
                    controller.close();
                }
            },
        });

        return new Response(stream, {
            headers: {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache, no-transform",
                Connection: "keep-alive",
                "X-Accel-Buffering": "no",
            },
        });
    }

    return makeStream(async (send) => {
        const suppliedApiKey = req.headers.get("x-llm-api-key")?.trim() ?? "";
        const suppliedBaseUrl = req.headers.get("x-llm-base-url")?.trim() ?? "";
        const suppliedModel = req.headers.get("x-llm-model")?.trim() ?? "";
        const apiKey = suppliedApiKey || (process.env.OPENROUTER_API_KEY ?? "");
        const openAlexApiKey = process.env.OPENALEX_API_KEY ?? "";
        const llmConfig: LlmConfig = suppliedApiKey
            ? {
                apiKey: suppliedApiKey,
                baseUrl: suppliedBaseUrl,
                model: suppliedModel,
            }
            : {
                apiKey,
            };

        if (!apiKey) {
            send({ type: "error", message: "OPENROUTER_API_KEY is not set. Add it to .env.local and restart the server." });
            return;
        }

        if (suppliedApiKey && (!suppliedBaseUrl || !suppliedModel)) {
            send({ type: "error", message: "Custom API key mode requires a base URL and model." });
            return;
        }

        let formData: FormData;
        try {
            formData = await req.formData();
        } catch {
            send({ type: "error", message: "Invalid form data in request." });
            return;
        }

        const rawKeywords = (formData.get("keywords") as string) ?? "";
        const researchQuestion = ((formData.get("research_question") as string) ?? "").trim();
        const maxPapers = Math.min(50, Math.max(1, parseInt((formData.get("max_papers") as string) ?? "20")));
        const researchFile = formData.get("research_file") as File | null;
        const selectedSources = formData
            .getAll("sources")
            .map((value) => String(value))
            .filter((value): value is SearchSource => value === "arxiv" || value === "openalex");

        const keywords = rawKeywords.split(",").map((keyword) => keyword.trim()).filter(Boolean);
        const sources = selectedSources.length ? selectedSources : (["arxiv", "openalex"] as SearchSource[]);

        if (!keywords.length) {
            send({ type: "error", message: "Please provide at least one keyword." });
            return;
        }

        if (!researchQuestion) {
            send({ type: "error", message: "Please provide a research question." });
            return;
        }

        send({ type: "progress", message: "Validating query and loading research context...", step: 1, total: 8 });

        let researchContext = "No additional research context was provided.";
        if (researchFile && researchFile.size > 0) {
            try {
                researchContext = await extractFileContext(researchFile);
                send({ type: "progress", message: `Loaded optional context from "${researchFile.name}".`, step: 1, total: 8 });
            } catch {
                send({ type: "progress", message: "Could not read the optional context file. Continuing without it.", step: 1, total: 8 });
            }
        }

        send({ type: "progress", message: "Retrieving candidate papers...", step: 2, total: 8 });

        const targets = allocateSourceTargets(sources, maxPapers);
        let arxivPapers: ResearchPaper[] = [];
        let openAlexPapers: ResearchPaper[] = [];

        if (sources.includes("arxiv")) {
            try {
                arxivPapers = await searchArxiv(keywords, targets.arxiv + (sources.length > 1 ? 3 : 0));
            } catch (err) {
                send({ type: "error", message: `arXiv search failed: ${err instanceof Error ? err.message : String(err)}` });
                return;
            }
        }

        if (sources.includes("openalex")) {
            try {
                openAlexPapers = await searchOpenAlex(keywords, targets.openalex + (sources.length > 1 ? 3 : 0), openAlexApiKey);
            } catch {
                send({ type: "progress", message: "OpenAlex search was unavailable. Continuing with the remaining source.", step: 2, total: 8 });
            }
        }

        const papers = combinePapersWithTargets(
            dedupePapers(arxivPapers),
            dedupePapers(openAlexPapers),
            targets,
            maxPapers
        );

        if (!papers.length) {
            send({ type: "error", message: `No papers found for "${keywords.join(", ")}". Try broader keywords.` });
            return;
        }

        send({
            type: "progress",
            message: `Normalizing ${papers.length} retrieved papers for query-aware extraction...`,
            step: 3,
            total: 8,
        });

        const results: QueryExtractionResult[] = [];
        for (let index = 0; index < papers.length; index++) {
            const paper = papers[index];
            send({
                type: "progress",
                message: `Extracting query-specific evidence [${index + 1}/${papers.length}] from "${paper.title.slice(0, 70)}"...`,
                step: 4,
                total: 8,
            });
            const result = await analyzePaper(paper, researchQuestion, researchContext, llmConfig);
            results.push(result);
            if (index < papers.length - 1) await sleep(500);
        }

        send({ type: "progress", message: "Filtering low-relevance papers...", step: 5, total: 8 });
        const filtered = results.filter((result) => !result.error && result.relevance_to_question >= 40);

        send({
            type: "progress",
            message: `Structured aggregation over ${filtered.length} relevant paper${filtered.length === 1 ? "" : "s"}...`,
            step: 6,
            total: 8,
        });
        const aggregated = aggregateInsights(filtered);

        send({ type: "progress", message: "Synthesizing direct answer from structured evidence...", step: 7, total: 8 });
        const answer = await generateAnswer(aggregated, filtered, researchQuestion, llmConfig);

        send({ type: "progress", message: "Building final structured response...", step: 8, total: 8 });
        const report = buildReport({
            keywords,
            researchQuestion,
            fileName: researchFile?.name ?? "",
            results,
            filtered,
            aggregated,
            answer,
        });

        send({
            type: "progress",
            message: `Analysis complete. Relevant papers kept: ${filtered.length}/${results.length}. Answer confidence: ${answer.confidence.toFixed(2)}.`,
            step: 8,
            total: 8,
        });
        send({ type: "complete", results: report });
    });
}
