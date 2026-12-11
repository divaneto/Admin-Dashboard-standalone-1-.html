/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next's own default (1MB) is well under this app's 25MB attachment limit
  // (MAX_ATTACHMENT_BYTES in lib/recordTypes.ts) — any real photo/document
  // upload past 1MB was crashing with a generic 500 before reaching that
  // check. A little headroom above 25MB covers multipart overhead.
  experimental: {
    serverActions: {
      bodySizeLimit: "26mb",
    },
  },
};
module.exports = nextConfig;
