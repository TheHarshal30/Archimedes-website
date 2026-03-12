import type { Metadata } from "next";

export const metadata: Metadata = {
    title: "Analyze — Archimedes AI",
    description: "Search papers, analyze them, and get AI-powered research insights.",
};

export default function AnalyzeLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    return <>{children}</>;
}
