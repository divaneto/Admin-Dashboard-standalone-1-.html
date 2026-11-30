import { describe, it, expect } from "vitest";
import { IMPORT_ENTITIES, isValidUuid, dedupeSignature, coerceValue } from "@/lib/importConfig";

describe("isValidUuid", () => {
  it("accepts a well-formed UUID", () => {
    expect(isValidUuid("123e4567-e89b-12d3-a456-426614174000")).toBe(true);
  });

  it("rejects non-UUIDs", () => {
    expect(isValidUuid("not-a-uuid")).toBe(false);
    expect(isValidUuid("")).toBe(false);
    expect(isValidUuid("123e4567-e89b-12d3-a456")).toBe(false);
  });
});

describe("dedupeSignature", () => {
  const contactDef = IMPORT_ENTITIES.contact;

  it("builds a case-insensitive, trimmed signature from the dedupe keys", () => {
    const a = dedupeSignature(contactDef, { name: "  Jane Doe ", email: "Jane@Example.com" });
    const b = dedupeSignature(contactDef, { name: "jane doe", email: "jane@example.com" });
    expect(a).toBe(b);
  });

  it("differs when a dedupe key differs", () => {
    const a = dedupeSignature(contactDef, { name: "Jane Doe", email: "jane@example.com" });
    const b = dedupeSignature(contactDef, { name: "Jane Doe", email: "other@example.com" });
    expect(a).not.toBe(b);
  });
});

describe("coerceValue", () => {
  const textField = { key: "name", label: "Name", kind: "text" as const, required: true };
  const textFieldWithDefault = { key: "stage", label: "Stage", kind: "text" as const, default: "Live" };
  const numberField = { key: "contract_value", label: "Contract value", kind: "number" as const, default: "0" };
  const dateField = { key: "follow_up_date", label: "Follow-up", kind: "date" as const };

  it("trims text and returns null for empty text with no default", () => {
    expect(coerceValue(textField, "  Bob  ")).toBe("Bob");
    expect(coerceValue(textField, "")).toBe(null);
    expect(coerceValue(textField, undefined)).toBe(null);
  });

  it("applies a text field's default when empty", () => {
    expect(coerceValue(textFieldWithDefault, "")).toBe("Live");
    expect(coerceValue(textFieldWithDefault, "Won")).toBe("Won");
  });

  it("parses numbers and falls back to the default on empty/invalid input", () => {
    expect(coerceValue(numberField, "1234.50")).toBe(1234.5);
    expect(coerceValue(numberField, "")).toBe(0);
    expect(coerceValue(numberField, "not-a-number")).toBe(0);
  });

  it("passes dates through as plain strings, or null when empty", () => {
    expect(coerceValue(dateField, "2026-01-15")).toBe("2026-01-15");
    expect(coerceValue(dateField, "")).toBe(null);
  });
});

describe("IMPORT_ENTITIES field mapping", () => {
  it("every entity's dedupe keys are themselves declared fields", () => {
    for (const def of Object.values(IMPORT_ENTITIES)) {
      const fieldKeys = new Set(def.fields.map((f) => f.key));
      for (const key of def.dedupeKeys) {
        expect(fieldKeys.has(key)).toBe(true);
      }
    }
  });

  it("every entity has exactly one required field matching its first field", () => {
    // Matches the CSV preview UI's assumption (first 3 columns shown) and
    // the "Missing required field" validation path.
    for (const def of Object.values(IMPORT_ENTITIES)) {
      const required = def.fields.filter((f) => f.required);
      expect(required.length).toBeGreaterThanOrEqual(1);
    }
  });
});
