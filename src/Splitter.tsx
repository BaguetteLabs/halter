import { useRef } from "react";

/** A drag handle. `onDrag` gets the distance moved since the drag began, in pixels. */
export function Splitter({ axis, onDrag, onEnd, onStart, label }: { axis: "x" | "y"; onDrag: (delta: number) => void; onEnd?: () => void; onStart?: () => void; label: string }) {
  const start = useRef<number | null>(null);
  return (
    <div
      className={`splitter splitter-${axis}`} role="separator" aria-orientation={axis === "x" ? "vertical" : "horizontal"} aria-label={label} tabIndex={0}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); start.current = axis === "x" ? e.clientX : e.clientY; onStart?.(); }}
      onPointerMove={(e) => { if (start.current !== null) onDrag((axis === "x" ? e.clientX : e.clientY) - start.current); }}
      onPointerUp={() => { start.current = null; onEnd?.(); }}
      onPointerCancel={() => { start.current = null; onEnd?.(); }}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 40 : 10;
        const back = axis === "x" ? "ArrowLeft" : "ArrowUp", fwd = axis === "x" ? "ArrowRight" : "ArrowDown";
        if (e.key === back || e.key === fwd) { e.preventDefault(); onStart?.(); onDrag(e.key === back ? -step : step); onEnd?.(); }
      }}
    />
  );
}
