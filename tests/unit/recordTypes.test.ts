import { describe, it, expect } from "vitest";
import { RECORD_TYPES, RECORD_TYPE_ORDER, MAX_ATTACHMENT_BYTES } from "@/lib/recordTypes";

// The generic record-type config drives createRecordAction/updateRecordAction
// (lib/actions.ts) directly as SQL column names, so its shape is a real
// correctness surface, not just data: a bad entry here is a SQL-injection or
// crash risk, not just a UI glitch.

describe("RECORD_TYPES config", () => {
  it("has exactly the 8 record types in RECORD_TYPE_ORDER, one-to-one", () => {
    expect(RECORD_TYPE_ORDER).toHaveLength(8);
    expect(new Set(RECORD_TYPE_ORDER)).toEqual(new Set(Object.keys(RECORD_TYPES)));
  });

  const SAFE_IDENTIFIER = /^[a-z][a-z0-9_]*$/;

  it("every table and field name is a safe, lowercase SQL identifier", () => {
    for (const def of Object.values(RECORD_TYPES)) {
      expect(def.table).toMatch(SAFE_IDENTIFIER);
      for (const field of def.fields) {
        expect(field.name).toMatch(SAFE_IDENTIFIER);
      }
    }
  });

  it("every type's titleField is one of its own declared fields", () => {
    for (const def of Object.values(RECORD_TYPES)) {
      expect(def.fields.some((f) => f.name === def.titleField)).toBe(true);
    }
  });

  it("every type has exactly one required field (its title)", () => {
    for (const def of Object.values(RECORD_TYPES)) {
      const required = def.fields.filter((f) => f.required);
      expect(required).toHaveLength(1);
      expect(required[0].name).toBe(def.titleField);
    }
  });

  it("every select field declares its default among its own options", () => {
    for (const def of Object.values(RECORD_TYPES)) {
      for (const field of def.fields) {
        if (field.type === "select") {
          expect(field.options && field.options.length).toBeGreaterThan(0);
          if (field.default !== undefined) {
            expect(field.options).toContain(field.default);
          }
        }
      }
    }
  });

  it("field names within one record type are unique", () => {
    for (const def of Object.values(RECORD_TYPES)) {
      const names = def.fields.map((f) => f.name);
      expect(new Set(names).size).toBe(names.length);
    }
  });

  it("caps attachments at 25MB per SPEC.md", () => {
    expect(MAX_ATTACHMENT_BYTES).toBe(25 * 1024 * 1024);
  });

  it("hasAttachment matches which record types actually carry attachment columns", () => {
    // enquiry, variation and task have no attachment column in migrations/001_init.sql.
    expect(RECORD_TYPES.enquiry.hasAttachment).toBe(false);
    expect(RECORD_TYPES.variation.hasAttachment).toBe(false);
    expect(RECORD_TYPES.task.hasAttachment).toBe(false);
    expect(RECORD_TYPES.quotation.hasAttachment).toBe(true);
    expect(RECORD_TYPES.stage_payment.hasAttachment).toBe(true);
    expect(RECORD_TYPES.document.hasAttachment).toBe(true);
    expect(RECORD_TYPES.site_photo.hasAttachment).toBe(true);
    expect(RECORD_TYPES.communication.hasAttachment).toBe(true);
  });
});
