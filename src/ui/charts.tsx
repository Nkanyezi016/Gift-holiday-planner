import { useState } from 'react';
import type { CSSProperties } from 'react';
import { cx } from './basics.tsx';

const color = (c: string) => ({ '--c': c }) as CSSProperties;
export const Dot = ({ c }: { c: string }) => <span className="dot" style={color(c)} />;

/** A clean axis: at most four steps of 1, 2, 2.5 or 5 times a power of ten. */
export function niceTicks(max: number): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / 4;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].find((m) => m * pow >= raw)! * pow;
  return Array.from({ length: Math.ceil(max / step - 1e-9) + 1 }, (_, i) => i * step);
}

export interface BarGroup { key: string; label: string; values: number[] }
export function BarChart({ groups, series, format, label }: { groups: BarGroup[]; series: { label: string; color: string }[]; format: (n: number) => string; label: string }) {
  const ticks = niceTicks(Math.max(...groups.flatMap((g) => g.values), 0));
  const top = ticks.at(-1)!;
  return (
    <figure className="chart">
      <div className="bars" role="group" aria-label={label}>
        <div className="axis" aria-hidden="true">{ticks.map((t) => <span key={t} style={{ bottom: `${(t / top) * 100}%` }}>{format(t)}</span>)}</div>
        <div className="plot">
          {ticks.map((t) => <div key={t} className="gridline" style={{ bottom: `${(t / top) * 100}%` }} />)}
          {groups.map((g) => (
            <div key={g.key} className="group" tabIndex={0} role="img" aria-label={`${g.label}: ${series.map((s, i) => `${s.label} ${format(g.values[i]!)}`).join(', ')}`}>
              {g.values.map((v, i) => <i key={i} style={{ ...color(series[i]!.color), height: `${(v / top) * 100}%` }} />)}
              <div className="tip" aria-hidden="true"><strong>{g.label}</strong>{series.map((s, i) => <div key={s.label}><Dot c={s.color} /> {s.label} {format(g.values[i]!)}</div>)}</div>
            </div>
          ))}
        </div>
        <div className="names" aria-hidden="true">{groups.map((g) => <span key={g.key} className="clip" title={g.label}>{g.label}</span>)}</div>
      </div>
      <figcaption className="legend" style={{ marginTop: 12, paddingLeft: 46 }}>{series.map((s) => <span key={s.label} className="row" style={{ gap: 7 }}><Dot c={s.color} />{s.label}</span>)}</figcaption>
    </figure>
  );
}

export interface Slice { key: string; label: string; value: number; color: string }
export function Donut({ slices, unit, size = 186 }: { slices: Slice[]; unit: string; size?: number }) {
  const [on, setOn] = useState<string | null>(null);
  const total = slices.reduce((t, s) => t + s.value, 0);
  const R = size / 2 - 6;
  const r = R * 0.58;
  const gap = slices.filter((s) => s.value).length > 1 ? 2.4 : 0;
  let at = -Math.PI / 2;
  const pt = (rad: number, a: number) => `${size / 2 + rad * Math.cos(a)} ${size / 2 + rad * Math.sin(a)}`;
  const arcs = slices.filter((s) => s.value > 0).map((s) => {
    const sweep = (s.value / total) * Math.PI * 2;
    const a0 = at + gap / 2 / R;
    const a1 = at + Math.min(sweep, Math.PI * 2 - 1e-4) - gap / 2 / R;
    const b0 = at + gap / 2 / r;
    const b1 = at + Math.min(sweep, Math.PI * 2 - 1e-4) - gap / 2 / r;
    const big = sweep > Math.PI ? 1 : 0;
    at += sweep;
    return { ...s, d: `M${pt(R, a0)}A${R} ${R} 0 ${big} 1 ${pt(R, a1)}L${pt(r, b1)}A${r} ${r} 0 ${big} 0 ${pt(r, b0)}Z` };
  });
  const focus = slices.find((s) => s.key === on);
  return (
    <div className="donut">
      <div className="ring-wrap" style={{ width: size, height: size }}>
        <svg width={size} height={size} role="img" aria-label={slices.map((s) => `${s.label} ${s.value}`).join(', ')}>
          <defs><linearGradient id="clay-sheen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".38" /><stop offset=".55" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#2a1050" stopOpacity=".2" /></linearGradient></defs>
          {total === 0 && <circle cx={size / 2} cy={size / 2} r={(R + r) / 2} fill="none" stroke="var(--sunk)" strokeWidth={R - r} />}
          {arcs.map((a) => (
            <g key={a.key} onMouseEnter={() => setOn(a.key)} onMouseLeave={() => setOn(null)}>
              <path d={a.d} fill={a.color} className={cx(on === a.key && 'on')} /><path d={a.d} fill="url(#clay-sheen)" className={cx(on === a.key && 'on')} pointerEvents="none" />
            </g>
          ))}
        </svg>
        <div className="mid" aria-hidden="true"><b>{focus ? focus.value : total}</b><span className="small muted">{focus ? focus.label.toLowerCase() : unit}</span></div>
      </div>
      <ul>
        {slices.map((s) => <li key={s.key} className={cx(on === s.key && 'on')} onMouseEnter={() => setOn(s.key)} onMouseLeave={() => setOn(null)}><Dot c={s.color} />{s.label}<b className="num">{s.value}</b></li>)}
      </ul>
    </div>
  );
}
