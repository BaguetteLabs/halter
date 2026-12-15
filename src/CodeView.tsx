import { useEffect, useRef } from "react";
import { EditorState, type Extension } from "@codemirror/state";
import { EditorView, lineNumbers } from "@codemirror/view";
import { HighlightStyle, foldGutter, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { css } from "@codemirror/lang-css";
import { html } from "@codemirror/lang-html";
import { rust } from "@codemirror/lang-rust";
import { python } from "@codemirror/lang-python";
import { xml } from "@codemirror/lang-xml";
import type { Lang } from "./lang";

// Colors come from the theme variables, so the viewer follows the theme.
const highlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.modifier, t.operatorKeyword], color: "var(--syn-keyword)" },
  { tag: [t.string, t.special(t.string), t.regexp], color: "var(--syn-string)" },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.className, t.typeName], color: "var(--syn-function)" },
  { tag: [t.number, t.bool, t.null, t.atom], color: "var(--syn-number)" },
  { tag: [t.comment, t.lineComment, t.blockComment], color: "var(--muted)", fontStyle: "italic" },
  { tag: [t.heading], color: "var(--syn-function)", fontWeight: "600" },
]);

function language(lang: Lang): Extension[] {
  switch (lang) {
    case "javascript": return [javascript()];
    case "jsx": return [javascript({ jsx: true })];
    case "typescript": return [javascript({ typescript: true })];
    case "tsx": return [javascript({ typescript: true, jsx: true })];
    case "json": return [json()];
    case "markdown": return [markdown()];
    case "css": return [css()];
    case "html": return [html()];
    case "rust": return [rust()];
    case "python": return [python()];
    case "xml": return [xml()];
    default: return [];
  }
}

/** A read-only, colored view of text. It never changes the file (story 5.1). */
export function CodeView({ text, lang }: { text: string; lang: Lang }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!host.current) return;
    const view = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: text,
        extensions: [
          EditorState.readOnly.of(true),
          EditorView.editable.of(false),
          lineNumbers(),
          foldGutter(), // fold arrows for JSON, XML and code (story 5.2)
          syntaxHighlighting(highlight),
          ...language(lang),
          EditorView.theme({
            "&": { height: "100%", color: "var(--fg)", backgroundColor: "var(--bg)", fontSize: "12.5px" },
            ".cm-scroller": { fontFamily: "SF Mono, ui-monospace, Menlo, monospace" },
            ".cm-gutters": { backgroundColor: "var(--sidebar)", color: "var(--muted)", border: "none" },
          }),
        ],
      }),
    });
    return () => view.destroy();
  }, [text, lang]);
  return <div className="code-view" ref={host} />;
}
