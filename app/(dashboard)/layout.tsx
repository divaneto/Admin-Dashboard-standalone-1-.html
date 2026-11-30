import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getSessionUserId } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import { queryOne, ensureSchema } from "@/lib/db";
import { DashboardShell } from "@/components/DashboardShell";

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  await ensureSchema();
  const branding = await queryOne<{ company_name: string }>("SELECT company_name FROM company_branding WHERE id=1");
  const companyName = branding?.company_name || "H.I.M Construction Ltd";

  return (
    <DashboardShell companyName={companyName} logoutAction={logoutAction}>
      {children}
    </DashboardShell>
  );
}
