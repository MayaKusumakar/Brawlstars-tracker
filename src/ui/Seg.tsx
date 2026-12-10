import type { CSSProperties } from 'react';

export interface SegOption<T extends string> {
  value: T;
  label: string;
  /** Optional colored dot before the label (a CSS color). */
  dot?: string;
}

/** A row of toggle chips where one is selected. */
export function Seg<T extends string>({ options, value, onChange, label }: {
  options: SegOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.value} type="button" className="chip" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.dot && <i className="dot" style={{ '--c': o.dot } as CSSProperties} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}
