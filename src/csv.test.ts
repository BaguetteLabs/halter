import { describe, expect, it } from "vitest";
import { delimiterFor, parseCsv } from "./csv";

describe("CSV and TSV (5.7)", () => {
  it("picks the delimiter from the extension", () => {
    expect(delimiterFor("a/b.csv")).toBe(",");
    expect(delimiterFor("b.TSV")).toBe("\t");
    expect(delimiterFor("b.txt")).toBeNull();
  });
  it("reads quoted commas, doubled quotes and line breaks in quotes", () => {
    expect(parseCsv('name,note\n"Doe, Jo","said ""hi"""\n"a\nb",x\n', ",")).toEqual([["name", "note"], ["Doe, Jo", 'said "hi"'], ["a\nb", "x"]]);
  });
  it("reads a TSV and CRLF lines without a final newline", () => {
    expect(parseCsv("a\tb\r\n1\t2", "\t")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("drops a byte order mark", () => {
    expect(parseCsv("﻿a,b\n", ",")[0]).toEqual(["a", "b"]);
  });
});
