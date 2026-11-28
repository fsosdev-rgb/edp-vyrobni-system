"use client";

import dynamic from "next/dynamic";
import type { Data } from "@/lib/types";

const PreviewWorkspace = dynamic(
  () => import("./workspace").then((module) => module.Workspace),
  {
    ssr: false,
    loading: () => (
      <main className="loading-page">Načítání ukázkového přehledu…</main>
    ),
  },
);

export function DemoPreview({ data }: { data: Data }) {
  return <PreviewWorkspace configured={false} previewData={data} />;
}
