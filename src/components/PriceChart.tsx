export function PriceChart({ data, label = "Price chart" }: { data: { time: string; equityEx: number }[]; label?: string }) {
  if (data.length === 0) {
    return <div className="emptyChart">No chart data</div>;
  }
  const width = 720;
  const height = 180;
  const values = data.map((point) => point.equityEx);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = Math.max(1, max - min);
  const points = data.map((point, index) => {
    const x = data.length === 1 ? 0 : (index / (data.length - 1)) * width;
    const y = height - ((point.equityEx - min) / range) * (height - 20) - 10;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  });

  return (
    <svg className="priceChart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      <polyline points={points.join(" ")} fill="none" stroke="currentColor" strokeWidth="3" />
      {data.map((point, index) => {
        const [x, y] = points[index].split(",").map(Number);
        return <circle key={point.time} cx={x} cy={y} r="4" />;
      })}
    </svg>
  );
}
