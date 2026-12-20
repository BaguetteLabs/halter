import { describe, expect, it } from "vitest";
import { editingBytes, viewAction } from "./termKeys";

const key = (key: string, mods: Partial<{ metaKey: boolean; altKey: boolean; ctrlKey: boolean; shiftKey: boolean }> = {}) => ({ key, metaKey: false, altKey: false, ctrlKey: false, shiftKey: false, ...mods });

describe("terminal editing keys", () => {
  it("moves by word with Option and by line with Cmd", () => {
    expect(editingBytes(key("ArrowLeft", { altKey: true }))).toBe("\x1bb");
    expect(editingBytes(key("ArrowRight", { altKey: true }))).toBe("\x1bf");
    expect(editingBytes(key("ArrowLeft", { metaKey: true }))).toBe("\x01");
    expect(editingBytes(key("ArrowRight", { metaKey: true }))).toBe("\x05");
  });
  it("deletes a word with Option and a line with Cmd", () => {
    expect(editingBytes(key("Backspace", { altKey: true }))).toBe("\x1b\x7f");
    expect(editingBytes(key("Backspace", { metaKey: true }))).toBe("\x15");
  });
  it("leaves plain keys and Ctrl combinations alone", () => {
    expect(editingBytes(key("ArrowLeft"))).toBeNull();
    expect(editingBytes(key("a"))).toBeNull();
    expect(editingBytes(key("ArrowLeft", { altKey: true, ctrlKey: true }))).toBeNull();
  });
  it("copies only with a selection, so Cmd+C never swallows nothing", () => {
    expect(viewAction(key("c", { metaKey: true }), true)).toBe("copy");
    expect(viewAction(key("c", { metaKey: true }), false)).toBeNull();
    expect(viewAction(key("v", { metaKey: true }), false)).toBe("paste");
    expect(viewAction(key("a", { metaKey: true }), false)).toBe("selectAll");
    expect(viewAction(key("k", { metaKey: true }), false)).toBe("clear");
    expect(viewAction(key("v"), false)).toBeNull();
  });
});
