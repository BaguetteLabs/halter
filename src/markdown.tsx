import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import "katex/dist/katex.min.css";

// While a reply streams, a code fence or a `$$` block may be open. Close it for display only,
// so half-streamed text does not flash raw markup. The stored text is never changed.
export function balance(text: string): string {
  let out = text;
  if ((out.match(/^```/gm) ?? []).length % 2 === 1) out += "\n```";
  const withoutFences = out.replace(/```[\s\S]*?```/g, "");
  if ((withoutFences.match(/\$\$/g) ?? []).length % 2 === 1) out += "\n$$";
  return out;
}

export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, { throwOnError: false, trust: false }], [rehypeHighlight, { detect: false }]]}
        components={{ a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a> }}
      >
        {balance(text)}
      </ReactMarkdown>
    </div>
  );
}
