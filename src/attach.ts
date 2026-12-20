// Attachments on a message (story 2.3). The shape matches the Rust `Attachment`.
export interface Att { name: string; path?: string | null; media_type?: string | null; data?: string | null }

export const MAX_PASTED_BYTES = 5 * 1024 * 1024;

/** The line shown in the chat for a message with attachments. */
export function shownText(text: string, atts: Att[]): string {
  if (atts.length === 0) return text;
  return `${text}\n\n📎 ${atts.map((a) => a.name).join(", ")}`;
}

/** Adds an attachment unless one with the same name and path is there already. */
export function addAtt(list: Att[], a: Att): Att[] {
  return list.some((x) => x.name === a.name && (x.path ?? "") === (a.path ?? "") && (x.data ?? "").length === (a.data ?? "").length) ? list : [...list, a];
}

/** A pasted or dropped image becomes an attachment; other pasted blobs are refused with a reason. */
export async function fromBlob(file: File): Promise<Att | string> {
  if (!file.type.startsWith("image/")) return `${file.name || "This item"} is not an image. Drop the file from Finder to attach it.`;
  if (file.size > MAX_PASTED_BYTES) return `${file.name || "The image"} is larger than 5 MB.`;
  const buf = new Uint8Array(await file.arrayBuffer());
  let bin = "";
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { name: file.name && file.name !== "image.png" ? file.name : `pasted-${Date.now()}.${file.type.split("/")[1] || "png"}`, media_type: file.type, data: btoa(bin) };
}
