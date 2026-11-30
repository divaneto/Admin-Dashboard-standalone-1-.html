import { put } from "@vercel/blob";

// Vercel Blob only supports public-access objects (there is no private/ACL
// option in the stable API) — the random suffix in the pathname (default
// on) is what keeps a URL from being guessable, the same "unguessable link"
// model the project's share links already rely on. BLOB_READ_WRITE_TOKEN is
// read automatically from the environment by put(); nothing here needs to
// know its value.
export async function uploadToBlob(
  folder: string,
  filename: string,
  buffer: Buffer,
  contentType: string
): Promise<string> {
  const safeName = (filename || "file").replace(/[\\/]+/g, "_");
  const blob = await put(`${folder}/${safeName}`, buffer, {
    access: "public",
    contentType: contentType || "application/octet-stream",
    addRandomSuffix: true,
  });
  return blob.url;
}
