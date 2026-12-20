import { createContext, useContext, type ReactNode } from "react";
import { toRel } from "./paths";

/** Lets chat text open a file in the Files entry (story 5.4). `null` outside a project. */
export const OpenPathContext = createContext<{ root: string; open: (rel: string) => void } | null>(null);

/** Shows `text` as a link when it is a project file path, else as it is. */
export function PathText({ text, children }: { text: string; children?: ReactNode }) {
  const ctx = useContext(OpenPathContext);
  const rel = ctx ? toRel(text, ctx.root) : null;
  if (!ctx || !rel) return <>{children ?? text}</>;
  return <button className="path-link" title={`Open ${rel}`} onClick={() => ctx.open(rel)}>{children ?? text}</button>;
}
