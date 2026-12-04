export function Segmented<T extends string | number>({
  value, options, onChange, className = '',
}: { value: T; options: { value: T; label: React.ReactNode; hint?: string }[]; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`segmented ${className}`} role="radiogroup">
      {options.map((o) => (
        <button key={String(o.value)} role="radio" aria-checked={o.value === value} className={o.value === value ? 'active' : ''} onClick={() => onChange(o.value)} title={o.hint}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
