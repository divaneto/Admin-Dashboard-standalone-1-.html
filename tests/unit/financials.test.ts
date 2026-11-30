import { describe, it, expect } from "vitest";
import {
  pendingVariationsTotal,
  approvedVariationsTotal,
  revisedContractValue,
  outstandingTotal,
  isStageOverdue,
  pipelineValueForProject,
  formatEUR,
  formatDateIE,
} from "@/lib/financials";

describe("financials: variations", () => {
  const variations = [
    { approval_status: "Pending", variation_value: "100.50" },
    { approval_status: "Approved", variation_value: 200 },
    { approval_status: "Rejected", variation_value: 50 },
    { approval_status: "Pending", variation_value: null },
  ];

  it("sums only Pending variations", () => {
    expect(pendingVariationsTotal(variations)).toBeCloseTo(100.5);
  });

  it("sums only Approved variations", () => {
    expect(approvedVariationsTotal(variations)).toBe(200);
  });

  it("adds approved variations onto the original contract value", () => {
    expect(revisedContractValue(1000, variations)).toBe(1200);
  });

  it("ignores Rejected and null-valued variations entirely", () => {
    // Rejected (50) must not appear in either total.
    expect(pendingVariationsTotal(variations) + approvedVariationsTotal(variations)).toBe(300.5);
  });
});

describe("financials: outstandingTotal", () => {
  it("excludes Planned stages", () => {
    const stages = [
      { status: "Planned", stage_amount: 500, amount_received: 0, due_date: null },
      { status: "Invoiced", stage_amount: 500, amount_received: 100, due_date: null },
    ];
    expect(outstandingTotal(stages)).toBe(400);
  });

  it("floors an overpaid stage's balance at 0 instead of going negative", () => {
    const stages = [
      { status: "Paid", stage_amount: 100, amount_received: 150, due_date: null },
      { status: "Invoiced", stage_amount: 200, amount_received: 50, due_date: null },
    ];
    // Without the floor this would be (-50) + 150 = 100; with it, 0 + 150 = 150.
    expect(outstandingTotal(stages)).toBe(150);
  });

  it("treats missing amounts as zero", () => {
    const stages = [{ status: "Invoiced", stage_amount: null, amount_received: null, due_date: null }];
    expect(outstandingTotal(stages)).toBe(0);
  });
});

describe("financials: isStageOverdue", () => {
  const today = new Date("2026-06-15T00:00:00Z");

  it("is never overdue while Planned", () => {
    expect(
      isStageOverdue({ status: "Planned", stage_amount: 100, amount_received: 0, due_date: "2020-01-01" }, today)
    ).toBe(false);
  });

  it("is not overdue once fully paid, even with a past due date", () => {
    expect(
      isStageOverdue({ status: "Paid", stage_amount: 100, amount_received: 100, due_date: "2020-01-01" }, today)
    ).toBe(false);
  });

  it("is not overdue with no due date set", () => {
    expect(
      isStageOverdue({ status: "Invoiced", stage_amount: 100, amount_received: 0, due_date: null }, today)
    ).toBe(false);
  });

  it("is overdue when unpaid, not planned, and due date has passed", () => {
    expect(
      isStageOverdue({ status: "Invoiced", stage_amount: 100, amount_received: 0, due_date: "2020-01-01" }, today)
    ).toBe(true);
  });

  it("is not overdue when the due date is still in the future", () => {
    expect(
      isStageOverdue({ status: "Invoiced", stage_amount: 100, amount_received: 0, due_date: "2030-01-01" }, today)
    ).toBe(false);
  });
});

describe("financials: pipelineValueForProject", () => {
  it("prefers an open quotation's value over the enquiry estimate (no double counting)", () => {
    const enquiries = [{ status: "New", estimated_value: 1000 }];
    const quotations = [{ status: "Sent", quotation_value: 1500 }];
    expect(pipelineValueForProject(enquiries, quotations)).toBe(1500);
  });

  it("falls back to the open enquiry estimate when there is no open quotation", () => {
    const enquiries = [{ status: "New", estimated_value: 1000 }];
    const quotations = [{ status: "Accepted", quotation_value: 1500 }];
    expect(pipelineValueForProject(enquiries, quotations)).toBe(1000);
  });

  it("is 0 when nothing is open", () => {
    const enquiries = [{ status: "Lost", estimated_value: 1000 }];
    const quotations = [{ status: "Rejected", quotation_value: 1500 }];
    expect(pipelineValueForProject(enquiries, quotations)).toBe(0);
  });
});

describe("financials: formatting", () => {
  it("formats EUR currency", () => {
    expect(formatEUR(1234.5)).toContain("1,234.50");
  });

  it("formats dates day-before-month (en-IE order), not US month/day order", () => {
    // en-IE's day/month/year digit grouping is what matters here, not
    // whether this ICU build zero-pads single digits.
    const [day, month, year] = formatDateIE("2026-03-05").split("/");
    expect(Number(day)).toBe(5);
    expect(Number(month)).toBe(3);
    expect(year).toBe("2026");
  });

  it("returns empty string for null/invalid dates", () => {
    expect(formatDateIE(null)).toBe("");
    expect(formatDateIE("not-a-date")).toBe("");
  });
});
