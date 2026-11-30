import { ensureSchema } from "@/lib/db";
import { GlobalRecordList } from "@/components/GlobalRecordList";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await ensureSchema();
  const { q = "" } = await searchParams;
  return <GlobalRecordList typeKey="communication" q={q} />;
}
