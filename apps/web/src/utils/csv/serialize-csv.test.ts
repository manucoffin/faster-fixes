import { describe, expect, it } from "vitest";

import { serializeCsv } from "@/utils/csv/serialize-csv";

describe("serializeCsv", () => {
  it("writes a header row from the keys, then one line per row", () => {
    const csv = serializeCsv([
      { firstName: "Ada", lastName: "Lovelace" },
      { firstName: "Alan", lastName: "Turing" },
    ]);

    expect(csv).toBe("firstName,lastName\r\nAda,Lovelace\r\nAlan,Turing");
  });

  it("quotes a field holding a comma, a quote or a line break", () => {
    const csv = serializeCsv([
      {
        name: "Lovelace, Ada",
        note: 'said "hello"',
        bio: "line one\nline two",
      },
    ]);

    expect(csv).toBe(
      'name,note,bio\r\n"Lovelace, Ada","said ""hello""","line one\nline two"',
    );
  });

  it("keeps a column for a key only some rows have", () => {
    const csv = serializeCsv([{ a: 1 }, { a: 2, b: 3 }]);

    expect(csv).toBe("a,b\r\n1,\r\n2,3");
  });

  it("writes null and undefined as an empty field", () => {
    const csv = serializeCsv([{ a: null, b: undefined, c: 0, d: false }]);

    expect(csv).toBe("a,b,c,d\r\n,,0,false");
  });

  it("writes a date as an ISO 8601 timestamp", () => {
    const csv = serializeCsv([{ at: new Date("2026-01-02T03:04:05.000Z") }]);

    expect(csv).toBe("at\r\n2026-01-02T03:04:05.000Z");
  });

  it("returns an empty string for no rows", () => {
    expect(serializeCsv([])).toBe("");
  });
});
