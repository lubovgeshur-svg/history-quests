// Легкий фоновий ефект сніжинок лише для скіну «Зимова Казка» (pointer-events: none, 60fps)
const FLAKES = [
  { left: '6%', size: 14, dur: '11s', delay: '0s' },
  { left: '15%', size: 10, dur: '14s', delay: '-3s' },
  { left: '25%', size: 16, dur: '12s', delay: '-6s' },
  { left: '36%', size: 12, dur: '15s', delay: '-2s' },
  { left: '47%', size: 15, dur: '10s', delay: '-5s' },
  { left: '58%', size: 11, dur: '13s', delay: '-1s' },
  { left: '68%', size: 17, dur: '12s', delay: '-7s' },
  { left: '78%', size: 12, dur: '14s', delay: '-4s' },
  { left: '88%', size: 15, dur: '11s', delay: '-8s' },
  { left: '94%', size: 10, dur: '16s', delay: '-2s' },
];

export default function SnowOverlay({ active }) {
  if (!active) return null;
  return (
    <div className="fixed inset-0 pointer-events-none z-10 overflow-hidden" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="snowflake"
          style={{
            left: f.left,
            fontSize: `${f.size}px`,
            animationDuration: f.dur,
            animationDelay: f.delay,
          }}
        >
          ❄
        </span>
      ))}
    </div>
  );
}
