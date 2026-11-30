"use client";

import { useEffect, useState } from "react";

interface ShareLinkRow {
  id: string;
  token: string;
  label: string;
  recipient_name: string | null;
  recipient_email: string | null;
  revoked: boolean;
  created_at: string;
}

export function ShareLinksCard({
  projectId,
  links,
  createAction,
  setRevokedAction,
}: {
  projectId: string;
  links: ShareLinkRow[];
  createAction: (formData: FormData) => void | Promise<void>;
  setRevokedAction: (linkId: string, projectId: string, revoked: boolean) => void | Promise<void>;
}) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  // Render the relative path on both server and first client paint, then
  // upgrade to the full origin after mount — avoids a hydration mismatch
  // from server/client disagreeing on window.location.
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  function shareUrl(token: string): string {
    return `${origin}/share/${token}`;
  }

  async function copy(link: ShareLinkRow) {
    try {
      await navigator.clipboard.writeText(shareUrl(link.token));
      setCopiedId(link.id);
      setTimeout(() => setCopiedId((c) => (c === link.id ? null : c)), 2000);
    } catch {
      // clipboard unavailable — fall back to a prompt so the link is still visible
      window.prompt("Copy this link:", shareUrl(link.token));
    }
  }

  return (
    <div className="card">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="font-semibold">Share links</h2>
          <p className="text-xs text-gray-500">
            Each link shows only this project&apos;s progress — no prices, no other projects. Requests submitted
            through a link are always attributed to the recipient below — they can&apos;t type a different name.
          </p>
        </div>
      </div>

      <form
        action={async (formData: FormData) => {
          await createAction(formData);
        }}
        className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]"
      >
        <input name="recipient_name" placeholder="Recipient name, e.g. Jane (architect)" className="input" required />
        <input name="recipient_email" type="email" placeholder="Recipient email" className="input" required />
        <button type="submit" className="btn-primary whitespace-nowrap">
          🔗 Create link
        </button>
      </form>

      {links.length === 0 ? (
        <div className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-gray-500">
          No links yet — create one above to share progress with a stakeholder.
        </div>
      ) : (
        <ul className="space-y-2">
          {links.map((link) => (
            <li
              key={link.id}
              className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 ${
                link.revoked ? "border-gray-100 bg-gray-50 opacity-60" : "border-gray-100"
              }`}
            >
              <div className="min-w-0">
                <div className="font-medium">
                  {link.recipient_name || link.label || "Untitled link"}
                  {link.recipient_email ? (
                    <span className="ml-1 font-normal text-gray-500">({link.recipient_email})</span>
                  ) : null}
                </div>
                <div className="truncate text-xs text-gray-500">
                  {link.revoked ? "Revoked" : shareUrl(link.token)}
                </div>
              </div>
              <div className="flex flex-none items-center gap-2">
                {!link.revoked ? (
                  <button type="button" onClick={() => copy(link)} className="btn-secondary">
                    {copiedId === link.id ? "Copied!" : "Copy link"}
                  </button>
                ) : null}
                <form
                  action={async () => {
                    await setRevokedAction(link.id, projectId, !link.revoked);
                  }}
                >
                  <button type="submit" className="btn-secondary">
                    {link.revoked ? "Restore" : "Revoke"}
                  </button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
