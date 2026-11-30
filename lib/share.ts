// Per-project stakeholder share links.
//
// A link is authenticated only by possessing its token (long, random,
// unguessable) — there are no stakeholder accounts. Anyone who creates a
// link can see progress on exactly one project and submit requests against
// it; the owner can label and revoke links individually.
//
// Resolving a token selects ONLY non-financial project columns — contract
// value and every money figure on any related record are never queried in
// this file, so there is no column to accidentally render on the public
// share page.

import crypto from "crypto";
import { query, queryOne } from "./db";

export function generateShareToken(): string {
  return crypto.randomBytes(24).toString("base64url");
}

export interface SharedProject {
  id: string;
  project_name: string;
  stage: string;
  site_address: string | null;
  scope_notes: string | null;
  next_action: string | null;
  follow_up_date: string | null;
}

export interface ResolvedShareLink {
  linkId: string;
  label: string;
  project: SharedProject;
}

export async function resolveShareToken(token: string): Promise<ResolvedShareLink | null> {
  if (!token) return null;
  const row = await queryOne<{
    link_id: string;
    label: string;
    revoked: boolean;
    project_id: string;
    project_name: string;
    stage: string;
    site_address: string | null;
    scope_notes: string | null;
    next_action: string | null;
    follow_up_date: string | null;
  }>(
    `SELECT l.id AS link_id, l.label, l.revoked,
            p.id AS project_id, p.project_name, p.stage, p.site_address,
            p.scope_notes, p.next_action, p.follow_up_date
     FROM project_share_links l
     JOIN projects p ON p.id = l.project_id
     WHERE l.token = $1`,
    [token]
  );
  if (!row || row.revoked) return null;
  return {
    linkId: row.link_id,
    label: row.label,
    project: {
      id: row.project_id,
      project_name: row.project_name,
      stage: row.stage,
      site_address: row.site_address,
      scope_notes: row.scope_notes,
      next_action: row.next_action,
      follow_up_date: row.follow_up_date,
    },
  };
}

export async function listShareLinks(projectId: string) {
  return query<{ id: string; token: string; label: string; revoked: boolean; created_at: string }>(
    "SELECT id, token, label, revoked, created_at FROM project_share_links WHERE project_id = $1 ORDER BY created_at DESC",
    [projectId]
  );
}
