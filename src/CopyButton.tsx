import { useState } from "react";

export function CopyButton({ getText, label = "Copy", title = label }: { getText: () => string; label?: string; title?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      className="copy"
      title={title}
      onClick={(e) => {
        e.stopPropagation();
        void navigator.clipboard.writeText(getText()).then(() => {
          setDone(true);
          setTimeout(() => setDone(false), 1500);
        });
      }}
    >
      {done ? "Copied" : label}
    </button>
  );
}
