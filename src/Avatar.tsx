import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { colorFromName, dominantColor, initial } from "./color";
import type { Project } from "./projects";

// The logo is read once per project and kept, with the color derived from it.
const cache = new Map<string, { url: string | null; color: string | null }>();

async function derive(url: string): Promise<string | null> {
  const img = new Image();
  img.src = url;
  try { await img.decode(); } catch { return null; }
  const c = document.createElement("canvas");
  c.width = c.height = 32;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, 32, 32);
  try { return dominantColor(ctx.getImageData(0, 0, 32, 32).data); } catch { return null; }
}

export function useIdentity(p: Project): { url: string | null; color: string } {
  const key = `${p.path}|${p.logo ?? ""}`;
  const [found, setFound] = useState(cache.get(key) ?? null);
  useEffect(() => {
    if (cache.has(key)) { setFound(cache.get(key)!); return; }
    let on = true;
    void (async () => {
      const url = await invoke<string | null>("project_logo", { path: p.path, chosen: p.logo }).catch(() => null);
      const color = url ? await derive(url) : null;
      cache.set(key, { url, color });
      if (on) setFound({ url, color });
    })();
    return () => { on = false; };
  }, [key, p.path, p.logo]);
  return { url: found?.url ?? null, color: p.color ?? found?.color ?? colorFromName(p.name) };
}

export function Avatar({ project, size = 18 }: { project: Project; size?: number }) {
  const { url, color } = useIdentity(project);
  return (
    <span className="avatar" style={{ width: size, height: size, background: url ? "transparent" : color, boxShadow: `0 0 0 1.5px ${color}` }} aria-hidden="true">
      {url ? <img src={url} alt="" /> : initial(project.name)}
    </span>
  );
}
