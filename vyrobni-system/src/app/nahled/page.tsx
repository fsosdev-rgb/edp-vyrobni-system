import { notFound } from "next/navigation";
import { DemoPreview } from "@/components/demo-preview";
import { createDemoData } from "@/lib/demo-data";

export const dynamic = "force-dynamic";

export default function PreviewPage() {
  // This route is only a local development preview, never a production login bypass.
  if (process.env.NODE_ENV !== "development") notFound();
  return <DemoPreview data={createDemoData()} />;
}
