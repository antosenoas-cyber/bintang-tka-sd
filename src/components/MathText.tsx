import { useEffect, useRef } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';

interface MathSegmentProps {
  latex: string;
  displayMode?: boolean;
}

/**
 * Mounts KaTeX safely onto an isolated span with trust disabled and
 * plain-text fallback on parse error.
 */
function KatexFormula({ latex, displayMode = false }: MathSegmentProps) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      katex.render(latex, el, {
        displayMode,
        throwOnError: false,
        trust: false,
        strict: false,
        output: 'htmlAndMathml',
      });
    } catch {
      el.textContent = latex;
    }
  }, [latex, displayMode]);

  return (
    <span
      ref={ref}
      className={displayMode ? 'my-2 block overflow-x-auto text-center' : 'inline-block align-middle'}
    />
  );
}

/**
 * Renders plain text mixed with inline `$...$` or block `$$...$$` LaTeX math.
 * Non-math prose is rendered strictly as React text nodes (XSS-safe).
 */
export function MathText({
  text,
  className = '',
}: {
  text: string;
  className?: string;
}) {
  if (!text) return null;

  // Split by $$...$$ first, then $...$
  const pattern = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
  const parts = text.split(pattern);

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith('$$') && part.endsWith('$$') && part.length > 4) {
          return <KatexFormula key={idx} latex={part.slice(2, -2).trim()} displayMode />;
        }
        if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
          return <KatexFormula key={idx} latex={part.slice(1, -1).trim()} />;
        }
        return <span key={idx}>{part}</span>;
      })}
    </span>
  );
}
