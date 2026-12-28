import { useEffect, useRef } from 'react';

export const ARENA_THEMES = [
  {
    id: 'olympic',
    label: 'Олімпійська Арена',
    shortLabel: 'Олімп',
    bgCenter: '#0E241C',
    bgMid: '#07140F',
    bgEdge: '#050B09',
    beamA: '16, 185, 129',
    beamB: '245, 158, 11',
    particleA: '245, 158, 11',
    particleB: '16, 185, 129',
    particleMode: 'rise',
    swatch: 'from-emerald-500 to-amber-400',
  },
  {
    id: 'antiquity',
    label: 'Античність',
    shortLabel: 'Античність',
    bgCenter: '#261D14',
    bgMid: '#15100B',
    bgEdge: '#0D0906',
    beamA: '217, 119, 6',
    beamB: '251, 191, 36',
    particleA: '251, 191, 36',
    particleB: '214, 186, 138',
    particleMode: 'drift',
    swatch: 'from-amber-700 to-amber-300',
  },
  {
    id: 'cossack',
    label: 'Козацький Степ',
    shortLabel: 'Степ',
    bgCenter: '#131D3B',
    bgMid: '#091024',
    bgEdge: '#060B18',
    beamA: '56, 189, 248',
    beamB: '249, 115, 22',
    particleA: '251, 146, 60',
    particleB: '251, 191, 36',
    particleMode: 'embers',
    swatch: 'from-indigo-500 to-orange-400',
  },
  {
    id: 'archive20',
    label: 'Архів XX ст.',
    shortLabel: 'Архів XX',
    bgCenter: '#1E1B16',
    bgMid: '#111214',
    bgEdge: '#0B0C0E',
    beamA: '245, 158, 11',
    beamB: '217, 179, 120',
    particleA: '253, 224, 71',
    particleB: '168, 162, 158',
    particleMode: 'dust',
    swatch: 'from-stone-500 to-amber-400',
  },
  {
    id: 'summit',
    label: 'Штурм Вершини',
    shortLabel: 'Вершина',
    bgCenter: '#102A3F',
    bgMid: '#091A28',
    bgEdge: '#06111A',
    beamA: '56, 189, 248',
    beamB: '226, 232, 240',
    particleA: '241, 245, 249',
    particleB: '125, 211, 252',
    particleMode: 'snow',
    swatch: 'from-sky-500 to-slate-200',
  },
];

function getTheme(themeId) {
  return ARENA_THEMES.find((t) => t.id === themeId) || ARENA_THEMES[0];
}

function SceneSilhouettes({ themeId }) {
  if (themeId === 'antiquity') {
    return (
      <svg
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
        aria-hidden="true"
      >
        {/* Фронтон та мармурові колони античного храму */}
        <g fill="#0A0704" stroke="#B4833E" strokeOpacity="0.35" strokeWidth="1.5">
          <polygon points="110,270 720,120 1330,270" />
          <rect x="130" y="270" width="1180" height="28" />
          {[190, 340, 490, 950, 1100, 1250].map((cx) => (
            <g key={cx}>
              <rect x={cx - 32} y="298" width="64" height="16" />
              <rect x={cx - 24} y="314" width="48" height="420" />
              <line x1={cx - 10} y1="314" x2={cx - 10} y2="734" strokeOpacity="0.2" />
              <line x1={cx + 10} y1="314" x2={cx + 10} y2="734" strokeOpacity="0.2" />
              <rect x={cx - 34} y="734" width="68" height="20" />
            </g>
          ))}
          <rect x="0" y="754" width="1440" height="56" />
        </g>
      </svg>
    );
  }

  if (themeId === 'cossack') {
    return (
      <svg
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-45"
        aria-hidden="true"
      >
        {/* Дальній пагорб і зоряний обрій */}
        <path
          d="M0,620 Q280,550 560,605 T1120,585 T1440,615 L1440,810 L0,810 Z"
          fill="#0B1328"
        />
        {/* Силует степової фортеці та частоколу зліва і справа */}
        <g fill="#050814" stroke="#F59E0B" strokeOpacity="0.2" strokeWidth="1.2">
          <path d="M0,665 L120,665 L120,580 L145,555 L170,580 L170,665 L240,665 L240,590 L260,570 L280,590 L280,665 L350,655 Q720,610 1090,655 L1160,665 L1160,565 L1195,525 L1230,565 L1230,665 L1295,665 L1295,595 L1315,575 L1335,595 L1335,665 L1440,665 L1440,810 L0,810 Z" />
        </g>
        {/* Тепле свічення вогнища біля обрію */}
        <ellipse cx="720" cy="655" rx="220" ry="65" fill="rgba(249,115,22,0.14)" />
      </svg>
    );
  }

  if (themeId === 'archive20') {
    const sprocketY = Array.from({ length: 14 }, (_, i) => 22 + i * 58);
    return (
      <svg
        viewBox="0 0 1440 810"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        aria-hidden="true"
      >
        {/* Ліва і права смуги кіноплівки */}
        <rect x="0" y="0" width="56" height="810" fill="rgba(0,0,0,0.45)" />
        <rect x="1384" y="0" width="56" height="810" fill="rgba(0,0,0,0.45)" />
        <line x1="56" y1="0" x2="56" y2="810" stroke="rgba(245,158,11,0.22)" strokeWidth="1" />
        <line x1="1384" y1="0" x2="1384" y2="810" stroke="rgba(245,158,11,0.22)" strokeWidth="1" />
        {sprocketY.map((y) => (
          <g key={y}>
            <rect x="14" y={y} width="26" height="32" rx="5" fill="#18191D" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
            <rect x="1400" y={y} width="26" height="32" rx="5" fill="#18191D" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
          </g>
        ))}
        {/* Легкі горизонтальні лінії архівного кадру */}
        <rect x="92" y="34" width="1256" height="742" fill="none" stroke="rgba(245,158,11,0.09)" strokeWidth="1" />
      </svg>
    );
  }

  if (themeId === 'summit') {
    return (
      <svg
        viewBox="0 0 1440 810"
        preserveAspectRatio="xMidYMax slice"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        aria-hidden="true"
      >
        {/* 3 шари гірських хребтів */}
        <path
          d="M0,590 L190,410 L350,510 L560,310 L760,460 L960,280 L1180,455 L1330,360 L1440,460 L1440,810 L0,810 Z"
          fill="#0D2538"
        />
        <path
          d="M0,635 L230,490 L430,575 L660,395 L870,540 L1080,425 L1290,565 L1440,495 L1440,810 L0,810 Z"
          fill="#081A28"
        />
        <path
          d="M0,695 L260,590 L520,665 L760,535 L1030,655 L1260,585 L1440,650 L1440,810 L0,810 Z"
          fill="#040D15"
        />
        {/* Тонкий світловий гребінь вершин */}
        <path
          d="M560,310 L620,360 M960,280 L1015,335 M190,410 L235,445"
          stroke="rgba(186,230,253,0.32)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  // olympic (за замовчуванням): елегантна геометрична арка арени
  return (
    <svg
      viewBox="0 0 1440 810"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
      aria-hidden="true"
    >
      <circle cx="720" cy="480" r="390" fill="none" stroke="rgba(16,185,129,0.2)" strokeWidth="1.5" />
      <circle cx="720" cy="480" r="510" fill="none" stroke="rgba(245,158,11,0.16)" strokeWidth="1" strokeDasharray="6 14" />
      <ellipse cx="720" cy="770" rx="680" ry="120" fill="none" stroke="rgba(245,158,11,0.18)" strokeWidth="1.5" />
    </svg>
  );
}

export default function ArenaBackdrop({
  themeId = 'olympic',
  spotlightBoost = 0.25,
  burstSignal = 0,
}) {
  const canvasRef = useRef(null);
  const themeRef = useRef(getTheme(themeId));
  const boostRef = useRef(spotlightBoost);
  const prevBurstRef = useRef(burstSignal);
  const burstQueueRef = useRef(0);

  useEffect(() => {
    themeRef.current = getTheme(themeId);
  }, [themeId]);

  useEffect(() => {
    boostRef.current = Math.max(boostRef.current, spotlightBoost);
  }, [spotlightBoost]);

  useEffect(() => {
    if (burstSignal > prevBurstRef.current) {
      burstQueueRef.current += 1;
    }
    prevBurstRef.current = burstSignal;
  }, [burstSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let rafId = null;
    let width = 0;
    let height = 0;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const particles = Array.from({ length: 56 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 1.2 + Math.random() * 2.8,
      vy: 0.00022 + Math.random() * 0.00045,
      vx: (Math.random() - 0.5) * 0.00026,
      phase: Math.random() * Math.PI * 2,
      primary: i % 3 !== 0,
    }));

    const sparks = [];
    const rings = [];

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener('resize', resize);

    function spawnGoldBurst() {
      const cx = width * 0.5;
      const cy = height * 0.44;
      rings.push({ x: cx, y: cy, r: 16, maxR: Math.max(width, height) * 0.64, alpha: 0.78 });
      rings.push({ x: cx, y: cy, r: 8, maxR: Math.max(width, height) * 0.42, alpha: 0.48 });
      for (let i = 0; i < 68; i += 1) {
        const angle = (Math.PI * 2 * i) / 68 + (Math.random() - 0.5) * 0.14;
        const speed = 2.0 + Math.random() * 5.0;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.9,
          life: 1,
          decay: 0.011 + Math.random() * 0.013,
          size: 1.8 + Math.random() * 2.8,
          isGold: Math.random() > 0.2,
        });
      }
    }

    let t = 0;
    function render() {
      t += 0.016;
      const theme = themeRef.current;

      const bgGrad = ctx.createRadialGradient(
        width * 0.5,
        height * 0.4,
        width * 0.04,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      bgGrad.addColorStop(0, theme.bgCenter);
      bgGrad.addColorStop(0.55, theme.bgMid);
      bgGrad.addColorStop(1, theme.bgEdge);
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, width, height);

      if (burstQueueRef.current > 0) {
        burstQueueRef.current -= 1;
        spawnGoldBurst();
      }

      boostRef.current = Math.max(0.22, boostRef.current * 0.992);
      const boost = boostRef.current;

      const drawBeam = (originX, sway, rgb, alpha) => {
        const targetX = width * 0.5 + Math.sin(t * 0.42 + sway) * width * 0.055;
        const targetY = height * 0.62;
        const beamW = width * 0.17;
        const grad = ctx.createLinearGradient(originX, 0, targetX, targetY);
        grad.addColorStop(0, `rgba(${rgb}, ${alpha})`);
        grad.addColorStop(0.65, `rgba(${rgb}, ${alpha * 0.26})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX - width * 0.045, 0);
        ctx.lineTo(originX + width * 0.045, 0);
        ctx.lineTo(targetX + beamW, targetY);
        ctx.lineTo(targetX - beamW, targetY);
        ctx.closePath();
        ctx.fill();
      };

      drawBeam(width * 0.17, 0, theme.beamA, 0.11 + boost * 0.07);
      drawBeam(width * 0.83, 2.1, theme.beamB, 0.12 + boost * 0.14);

      if (boost > 0.34) {
        const cGrad = ctx.createLinearGradient(width * 0.5, 0, width * 0.5, height * 0.74);
        cGrad.addColorStop(0, `rgba(245, 158, 11, ${(boost - 0.3) * 0.3})`);
        cGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = cGrad;
        ctx.beginPath();
        ctx.moveTo(width * 0.43, 0);
        ctx.lineTo(width * 0.57, 0);
        ctx.lineTo(width * 0.7, height * 0.8);
        ctx.lineTo(width * 0.3, height * 0.8);
        ctx.closePath();
        ctx.fill();
      }

      // Тематичні живі частинки
      particles.forEach((p) => {
        if (theme.particleMode === 'snow') {
          p.y += p.vy * 1.35;
          p.x += Math.sin(t * 0.9 + p.phase) * 0.00035;
        } else if (theme.particleMode === 'embers') {
          p.y -= p.vy * 1.5;
          p.x += Math.sin(t * 1.8 + p.phase) * 0.00045;
        } else if (theme.particleMode === 'dust' || theme.particleMode === 'drift') {
          p.x += p.vx * 0.7;
          p.y += Math.sin(t * 0.6 + p.phase) * 0.00018;
        } else {
          p.y -= p.vy;
          p.x += p.vx + Math.sin(t + p.phase) * 0.0001;
        }

        if (p.y < -0.04) { p.y = 1.04; p.x = Math.random(); }
        if (p.y > 1.04) { p.y = -0.04; p.x = Math.random(); }
        if (p.x < -0.04) p.x = 1.04;
        if (p.x > 1.04) p.x = -0.04;

        const alpha = 0.22 + (Math.sin(t * 1.4 + p.phase) * 0.5 + 0.5) * 0.45;
        ctx.beginPath();
        ctx.arc(p.x * width, p.y * height, p.r, 0, Math.PI * 2);
        const rgb = p.primary ? theme.particleA : theme.particleB;
        ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
        ctx.fill();
      });

      // Радіальний золотий спалах (кільця)
      for (let i = rings.length - 1; i >= 0; i -= 1) {
        const ring = rings[i];
        ring.r += (ring.maxR - ring.r) * 0.068 + 4;
        ring.alpha *= 0.94;
        if (ring.alpha < 0.015) {
          rings.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(245, 158, 11, ${ring.alpha})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      // Золоті іскри спалаху
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.055;
        sp.vx *= 0.985;
        sp.life -= sp.decay;
        if (sp.life <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
        ctx.fillStyle = sp.isGold
          ? `rgba(251, 191, 36, ${sp.life})`
          : `rgba(52, 211, 153, ${sp.life * 0.9})`;
        ctx.fill();
      }

      rafId = window.requestAnimationFrame(render);
    }

    rafId = window.requestAnimationFrame(render);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
      <SceneSilhouettes themeId={themeId} />
    </div>
  );
}
