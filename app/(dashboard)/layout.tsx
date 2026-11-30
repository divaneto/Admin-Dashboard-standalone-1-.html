import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUserId } from "@/lib/auth";
import { logoutAction } from "@/lib/actions";
import { queryOne, ensureSchema } from "@/lib/db";

const NAV = [
  {
    group: "Workspace",
    items: [
      { href: "/projects", label: "Projects", icon: "🏗️" },
      { href: "/tasks", label: "Tasks", icon: "🗓️" },
      { href: "/communications", label: "Communications", icon: "💬" },
      { href: "/requests", label: "Requests", icon: "📨" },
    ],
  },
  {
    group: "Commercial",
    items: [
      { href: "/enquiries", label: "Enquiries", icon: "📥" },
      { href: "/quotations", label: "Quotations", icon: "📄" },
      { href: "/variations", label: "Variations", icon: "🔀" },
      { href: "/stage-payments", label: "Stage payments", icon: "💶" },
    ],
  },
  {
    group: "Project resources",
    items: [
      { href: "/documents", label: "Documents", icon: "📁" },
      { href: "/site-photos", label: "Site photos", icon: "🖼️" },
      { href: "/contacts", label: "Contacts", icon: "👤" },
      { href: "/suppliers", label: "Suppliers & trades", icon: "🧰" },
      { href: "/templates", label: "Templates", icon: "📋" },
    ],
  },
];

export default async function DashboardLayout({ children }: { children: ReactNode }) {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  await ensureSchema();
  const branding = await queryOne<{ company_name: string }>("SELECT company_name FROM company_branding WHERE id=1");
  const companyName = branding?.company_name || "H.I.M Construction Ltd";

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-64 flex-none flex-col bg-navy-950 text-white">
        <div className="flex items-center gap-2 px-5 pb-4 pt-6">
          <div className="flex h-9 w-9 flex-none items-center justify-center overflow-hidden rounded-lg bg-white">
            <Image src="/him-icon.svg" alt="H.I.M Construction" width={36} height={36} className="h-full w-full object-contain" />
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">{companyName}</div>
            <div className="text-xs text-white/50">Project CRM</div>
          </div>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-4">
          {NAV.map((group) => (
            <div key={group.group} className="mb-5">
              <div className="mb-1.5 px-2 text-[11px] font-semibold uppercase tracking-wide text-white/40">
                {group.group}
              </div>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-white/80 hover:bg-white/10 hover:text-white"
                  >
                    <span className="text-base leading-none">{item.icon}</span>
                    {item.label}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3">
          <Link href="/branding" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-white/70 hover:bg-white/10">
            <span>🏷️</span> Company branding
          </Link>
          <form action={logoutAction}>
            <button type="submit" className="mt-1 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm text-white/50 hover:bg-white/10">
              <span>↩️</span> Sign out
            </button>
          </form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 bg-[#f4f3f0]">
        <div className="flex items-center justify-end gap-2 border-b border-gray-200 bg-white px-6 py-2.5 text-sm text-gray-500">
          <span className="h-2 w-2 rounded-full bg-emerald-500" /> Private workspace
          <span className="ml-2 flex h-6 w-6 items-center justify-center rounded-full bg-navy-900 text-[11px] font-semibold text-white">
            HI
          </span>
        </div>
        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
