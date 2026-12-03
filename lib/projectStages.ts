// Project lifecycle stages, covering pre-contract pipeline through to
// close — the same split most construction/job CRMs use (Buildertrend,
// Procore, JobNimbus, CoConstruct): lead -> quoted -> won/lost -> active
// work (live / on hold / stopped) -> closed (complete / cancelled).
export const PROJECT_STAGES = [
  "Enquiry",
  "Quoted",
  "Lost",
  "Live",
  "On hold",
  "Stopped",
  "Complete",
  "Cancelled",
] as const;

export type ProjectStage = (typeof PROJECT_STAGES)[number];

const STAGE_COLORS: Record<string, string> = {
  Enquiry: "bg-sky-50 text-sky-700",
  Quoted: "bg-amber-50 text-amber-700",
  Lost: "bg-gray-100 text-gray-500",
  Live: "bg-emerald-50 text-emerald-700",
  "On hold": "bg-amber-100 text-amber-800",
  Stopped: "bg-orange-100 text-orange-800",
  Complete: "bg-navy-900/10 text-navy-900",
  Cancelled: "bg-red-50 text-red-700",
};

const FALLBACK_COLOR = "bg-gray-100 text-gray-600";

export function stagePillClasses(stage: string): string {
  return STAGE_COLORS[stage] || FALLBACK_COLOR;
}
