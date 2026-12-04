export default function NodeSparkline({ points, isAlert }) {
  if (!points || points.length < 2) return null;

  const recent = points.slice(-18);
  const values = recent.map((p) => p.temp);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.2, max - min);

  const width = 56;
  const height = 20;
  const coords = values
    .map((val, idx) => {
      const x = (idx / (values.length - 1)) * width;
      const y = height - 2 - ((val - min) / span) * (height - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-14 h-5 shrink-0 overflow-visible"
      aria-hidden="true"
    >
      <polyline
        fill="none"
        stroke={isAlert ? '#fb7185' : '#34d399'}
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  );
}
