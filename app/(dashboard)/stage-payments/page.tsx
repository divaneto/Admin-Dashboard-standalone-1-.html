import { ensureSchema } from "@/lib/db";
import { GlobalRecordList } from "@/components/GlobalRecordList";

export default async function Page() {
  await ensureSchema();
  return <GlobalRecordList typeKey="stage_payment" />;
}
