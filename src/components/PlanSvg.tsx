/** Oddiy sxematik reja: xonalar soniga qarab bo'linadi. Haqiqiy loyiha chizmasi emas. */
export function PlanSvg({ rooms, area }: { rooms: number; area: number }) {
  const W = 300, H = 190;
  type R = [number, number, number, number, string];
  const cells: R[] =
    rooms <= 1
      ? [[0, 0, 190, 190, "xona"], [190, 0, 110, 110, "oshxona"], [190, 110, 60, 80, "hammom"], [250, 110, 50, 80, "dahliz"]]
      : rooms === 2
        ? [[0, 0, 160, 110, "mehmonxona"], [160, 0, 140, 110, "yotoq"], [0, 110, 120, 80, "oshxona"], [120, 110, 100, 80, "dahliz"], [220, 110, 80, 80, "hammom"]]
        : [[0, 0, 130, 110, "mehmonxona"], [130, 0, 90, 110, "yotoq"], [220, 0, 80, 110, "yotoq"], [0, 110, 110, 80, "oshxona"], [110, 110, 120, 80, "dahliz"], [230, 110, 70, 80, "hammom"]];
  return (
    <figure style={{ margin: 0 }}>
      <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} width="100%" role="img" aria-label={`${rooms} xonali reja, ${area} m²`} style={{ maxWidth: 340, display: "block" }}>
        {cells.map(([x, y, w, h, label], i) => (
          <g key={i}>
            <rect x={x} y={y} width={w} height={h} fill="#fff" stroke="#23221f" strokeWidth="1" />
            <text x={x + w / 2} y={y + h / 2 + 4} textAnchor="middle" fontSize="11" fill="#57534b" fontFamily="IBM Plex Sans, sans-serif">{label}</text>
          </g>
        ))}
        <rect x="0" y="0" width={W} height={H} fill="none" stroke="#23221f" strokeWidth="3" />
        <line x1="20" y1={H} x2="60" y2={H} stroke="#fbfaf6" strokeWidth="4" />
      </svg>
      <figcaption className="small muted">Sxematik reja, o'lchamsiz. Umumiy maydon {area} m².</figcaption>
    </figure>
  );
}
