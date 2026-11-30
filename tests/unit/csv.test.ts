import { describe, it, expect } from "vitest";
import { toCSV, parseCSV } from "@/lib/csv";

describe("toCSV", () => {
  const columns = [
    { key: "name", label: "Name" },
    { key: "note", label: "Note" },
  ];

  it("writes a header row and one row per record", () => {
    const csv = toCSV([{ name: "Alice", note: "hello" }], columns);
    expect(csv).toBe("Name,Note\r\nAlice,hello\r\n");
  });

  it("quotes fields containing commas, quotes or newlines", () => {
    const csv = toCSV([{ name: 'A, "B"', note: "line1\nline2" }], columns);
    expect(csv).toContain('"A, ""B"""');
    expect(csv).toContain('"line1\nline2"');
  });

  it("escapes formula-injection prefixes with a leading apostrophe", () => {
    for (const dangerous of ["=cmd()", "+1+1", "-1+1", "@SUM(A1)"]) {
      const csv = toCSV([{ name: dangerous, note: "" }], columns);
      const firstDataCell = csv.split("\r\n")[1].split(",")[0];
      expect(firstDataCell.startsWith("'")).toBe(true);
    }
  });

  it("renders null/undefined as empty string", () => {
    const csv = toCSV([{ name: null, note: undefined }], columns);
    expect(csv).toBe("Name,Note\r\n,\r\n");
  });

  it("produces just the header for an empty row set", () => {
    expect(toCSV([], columns)).toBe("Name,Note\r\n");
  });
});

describe("parseCSV", () => {
  it("parses a simple CSV", () => {
    const rows = parseCSV("a,b\n1,2\n3,4");
    expect(rows).toEqual([
      ["a", "b"],
      ["1", "2"],
      ["3", "4"],
    ]);
  });

  it("handles quoted fields with embedded commas and newlines", () => {
    const rows = parseCSV('name,note\n"Smith, John","line1\nline2"');
    expect(rows[1]).toEqual(["Smith, John", "line1\nline2"]);
  });

  it("handles escaped double quotes inside quoted fields", () => {
    const rows = parseCSV('name\n"She said ""hi"""');
    expect(rows[1]).toEqual(['She said "hi"']);
  });

  it("handles CRLF line endings", () => {
    const rows = parseCSV("a,b\r\n1,2\r\n");
    expect(rows).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("drops fully blank lines", () => {
    const rows = parseCSV("a,b\n\n1,2\n   ,  \n");
    expect(rows).toEqual([
      ["a", "b"],
      ["1", "2"],
    ]);
  });

  it("round-trips through toCSV", () => {
    const original = [{ name: "Jane \"J\" Doe", note: "a,b\nc" }];
    const columns = [{ key: "name", label: "Name" }, { key: "note", label: "Note" }];
    const csv = toCSV(original, columns);
    const parsed = parseCSV(csv);
    expect(parsed[0]).toEqual(["Name", "Note"]);
    expect(parsed[1]).toEqual(["Jane \"J\" Doe", "a,b\nc"]);
  });
});
