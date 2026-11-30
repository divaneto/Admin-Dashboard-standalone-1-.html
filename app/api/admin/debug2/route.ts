import { NextResponse } from "next/server";
import { getSessionUserId } from "@/lib/auth";
import { queryOne } from "@/lib/db";
import { fetchBlobStream } from "@/lib/blob";
import { get } from "@vercel/blob";

export async function GET() {
  const userId = await getSessionUserId();
  if (!userId) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const id = "bc88ed70-5cfc-47bc-9d0a-f586b41097dc";
  const row = await queryOne<{
    attachment_url: string | null;
    attachment_data: Buffer | null;
    attachment_mime: string | null;
    attachment_name: string | null;
  }>(`SELECT attachment_url, attachment_data, attachment_mime, attachment_name FROM quotations WHERE id = $1`, [id]);

  const out: Record<string, unknown> = {
    rowExists: !!row,
    attachment_url: row?.attachment_url ?? null,
    hasAttachmentData: row?.attachment_data != null,
    attachmentDataType: row?.attachment_data ? row.attachment_data.constructor?.name : null,
    attachmentDataLength: row?.attachment_data ? row.attachment_data.length : null,
    attachment_mime: row?.attachment_mime ?? null,
    attachment_name: row?.attachment_name ?? null,
  };

  if (row?.attachment_url) {
    try {
      const direct = await get(row.attachment_url, { access: "private" });
      out.directGetOk = !!direct;
      out.directGetStatus = direct?.statusCode;
    } catch (err) {
      out.directGetError = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    }

    try {
      const viaHelper = await fetchBlobStream(row.attachment_url);
      out.viaHelperOk = !!viaHelper;
    } catch (err) {
      out.viaHelperThrew = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    }
  }

  return NextResponse.json(out);
}
