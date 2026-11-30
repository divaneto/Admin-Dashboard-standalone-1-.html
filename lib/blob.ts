import { put, get } from "@vercel/blob";

// The connected Blob store is configured for PRIVATE access (not public),
// so every blob written here needs `access: "private"` on put(), and
// reading one back means calling get() server-side (authenticated via
// BLOB_READ_WRITE_TOKEN, read automatically from the environment) rather
// than redirecting the browser straight to the blob's URL. That actually
// matches this app's existing security model better than a public URL
// would have: the serving routes keep doing their own session/share-token
// check before anything is returned, same as the old bytea-in-Postgres
// path did.
export async function uploadToBlob(
  folder: string,
  filename: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const safeName = (filename || "file").replace(/[\\/]+/g, "_");
  const blob = await put(`${folder}/${safeName}`, buffer, {
    access: "private",
    contentType: contentType || "application/octet-stream",
    addRandomSuffix: true,
  });
  return blob.url;
}

export interface BlobStream {
  stream: ReadableStream<Uint8Array>;
  contentType: string | null;
}

// For the serving routes: stream the bytes straight through without
// buffering the whole file in memory.
export async function fetchBlobStream(url: string): Promise<BlobStream | null> {
  try {
    const result = await get(url, { access: "private" });
    if (!result || result.statusCode !== 200 || !result.stream) return null;
    return { stream: result.stream, contentType: result.blob.contentType };
  } catch {
    return null;
  }
}

// For the project ZIP export, which needs the whole file as bytes to hand
// to JSZip.
export async function fetchBlobBuffer(url: string): Promise<Buffer | null> {
  const found = await fetchBlobStream(url);
  if (!found) return null;
  const chunks: Uint8Array[] = [];
  const reader = found.stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) chunks.push(value);
  }
  return Buffer.concat(chunks.map((c) => Buffer.from(c)));
}
