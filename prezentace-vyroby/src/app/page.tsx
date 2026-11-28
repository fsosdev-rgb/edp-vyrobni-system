import { DemoPreview } from "@/components/demo-preview";
import { createDemoData } from "@/lib/demo-data";
export default function Page() { return <DemoPreview data={createDemoData()} />; }
