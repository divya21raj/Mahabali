export function LineChart({
  points,
  formatValue,
  ariaLabel,
}: {
  points: { label: string; value: number }[];
  formatValue: (value: number) => string;
  ariaLabel: string;
}) {
  if (points.length === 0) return null;
  const width = 640;
  const height = 220;
  const pad = { left: 56, right: 16, top: 18, bottom: 32 };
  const values = points.map((point) => point.value);
  let min = Math.min(...values);
  let max = Math.max(...values);
  if (min === max) {
    min -= 1;
    max += 1;
  } else {
    const span = max - min;
    min -= span * 0.1;
    max += span * 0.1;
  }
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = height - pad.top - pad.bottom;
  const xAt = (index: number) =>
    pad.left + (points.length === 1 ? innerWidth / 2 : (index / (points.length - 1)) * innerWidth);
  const yAt = (value: number) => pad.top + ((max - value) / (max - min)) * innerHeight;
  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${xAt(index).toFixed(1)} ${yAt(point.value).toFixed(1)}`)
    .join(' ');
  const ticks = [max, (max + min) / 2, min];
  const labelIndexes = points.length <= 3 ? points.map((_, index) => index) : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="h-auto w-full">
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={pad.left} x2={width - pad.right} y1={yAt(tick)} y2={yAt(tick)} className="stroke-line" strokeWidth="1" />
          <text x={pad.left - 8} y={yAt(tick) + 4} textAnchor="end" className="fill-muted text-[11px]">
            {formatValue(tick)}
          </text>
        </g>
      ))}
      <path d={path} fill="none" className="stroke-accent" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      {points.map((point, index) => (
        <circle key={`${point.label}-${index}`} cx={xAt(index)} cy={yAt(point.value)} r="4" className="fill-accent" />
      ))}
      {labelIndexes.map((index) => (
        <text key={index} x={xAt(index)} y={height - 8} textAnchor="middle" className="fill-muted text-[11px]">
          {points[index]?.label}
        </text>
      ))}
    </svg>
  );
}

export function BarChart({
  points,
  formatValue,
  ariaLabel,
}: {
  points: { label: string; value: number }[];
  formatValue: (value: number) => string;
  ariaLabel: string;
}) {
  if (points.length === 0) return null;
  const barWidth = 52;
  const gap = 8;
  const height = 190;
  const padTop = 18;
  const padBottom = 36;
  const width = Math.max(points.length * (barWidth + gap) + 8, 280);
  const max = Math.max(...points.map((point) => point.value), 1);

  return (
    <div className="overflow-x-auto pb-1">
      <svg width={width} height={height} role="img" aria-label={ariaLabel}>
        {points.map((point, index) => {
          const barHeight = Math.max(2, (point.value / max) * (height - padTop - padBottom));
          const x = 4 + index * (barWidth + gap);
          const y = height - padBottom - barHeight;
          return (
            <g key={`${point.label}-${index}`}>
              <rect x={x} y={y} width={barWidth} height={barHeight} rx="6" className={point.value > 0 ? 'fill-accent' : 'fill-line'} />
              <text x={x + barWidth / 2} y={height - 14} textAnchor="middle" className="fill-muted text-[10px]">
                {point.label}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="sr-only">{points.map((point) => `${point.label}: ${formatValue(point.value)}`).join(', ')}</p>
    </div>
  );
}
