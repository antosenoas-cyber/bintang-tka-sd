interface MathToolbarProps {
  onInsert: (snippet: string) => void;
  compact?: boolean;
}

const MATH_SNIPPETS: { label: string; title: string; snippet: string }[] = [
  { label: 'a/b', title: 'Pecahan', snippet: '$\\frac{a}{b}$' },
  { label: 'x²', title: 'Pangkat dua', snippet: '$x^2$' },
  { label: 'xⁿ', title: 'Pangkat', snippet: '$x^{n}$' },
  { label: '√x', title: 'Akar kuadrat', snippet: '$\\sqrt{x}$' },
  { label: '∛x', title: 'Akar pangkat tiga', snippet: '$\\sqrt[3]{x}$' },
  { label: '×', title: 'Kali', snippet: '×' },
  { label: '÷', title: 'Bagi', snippet: '÷' },
  { label: '±', title: 'Kurang lebih', snippet: '±' },
  { label: '≠', title: 'Tidak sama dengan', snippet: '≠' },
  { label: '≤', title: 'Kurang dari atau sama', snippet: '≤' },
  { label: '≥', title: 'Lebih dari atau sama', snippet: '≥' },
  { label: '°', title: 'Derajat', snippet: '°' },
  { label: 'π', title: 'Pi', snippet: 'π' },
  { label: '∠', title: 'Sudut', snippet: '∠' },
  { label: '△', title: 'Segitiga', snippet: '△' },
  { label: 'cm²', title: 'Sentimeter persegi', snippet: 'cm²' },
  { label: 'cm³', title: 'Sentimeter kubik', snippet: 'cm³' },
];

export function MathToolbar({ onInsert, compact = false }: MathToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#d6c9b2] bg-[#f4ede0] p-1.5">
      {!compact && (
        <span className="px-1.5 text-[11px] font-bold text-ink-muted whitespace-nowrap">
          Simbol:
        </span>
      )}
      {MATH_SNIPPETS.map((item) => (
        <button
          key={item.title}
          type="button"
          title={item.title}
          onClick={() => onInsert(item.snippet)}
          className="rounded-lg border border-[#c9bba2] bg-[#fffdf8] px-2 py-1 font-mono text-xs font-bold text-ink shadow-[0_1px_0_#c2b399] hover:bg-[#eaf2fb] hover:border-[#7ca7d7] active:translate-y-[1px] cursor-pointer"
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}
