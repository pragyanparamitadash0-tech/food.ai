import type { ThemeOption } from '../types/foodscan.ts';

interface AtmosphereBackdropProps {
  theme: ThemeOption;
}

const CRUMB_PARTICLES = [
  { left: '6%', top: '14%', size: 5, color: '#B07D4F', duration: '19s', delay: '0s' },
  { left: '14%', top: '62%', size: 4, color: '#C89B6E', duration: '23s', delay: '-4s' },
  { left: '84%', top: '18%', size: 6, color: '#9C6B3F', duration: '21s', delay: '-2s' },
  { left: '92%', top: '48%', size: 4, color: '#CFA67E', duration: '17s', delay: '-7s' },
  { left: '78%', top: '80%', size: 5, color: '#A9784D', duration: '25s', delay: '-5s' },
  { left: '22%', top: '86%', size: 3, color: '#BE8E60', duration: '20s', delay: '-9s' },
  { left: '4%', top: '40%', size: 4, color: '#B98759', duration: '22s', delay: '-3s' },
  { left: '95%', top: '76%', size: 3, color: '#C39467', duration: '18s', delay: '-6s' },
];

const STAR_PARTICLES = [
  { left: '7%', top: '12%', size: 2.5, duration: '6.5s', delay: '0s' },
  { left: '16%', top: '28%', size: 2, duration: '8s', delay: '-2s' },
  { left: '10%', top: '74%', size: 3, duration: '7.2s', delay: '-4s' },
  { left: '24%', top: '88%', size: 2, duration: '9s', delay: '-1s' },
  { left: '82%', top: '14%', size: 3, duration: '6.8s', delay: '-3s' },
  { left: '91%', top: '32%', size: 2, duration: '8.4s', delay: '-5s' },
  { left: '88%', top: '68%', size: 2.5, duration: '7.5s', delay: '-1.5s' },
  { left: '74%', top: '86%', size: 2, duration: '9.2s', delay: '-6s' },
  { left: '48%', top: '8%', size: 2, duration: '7.8s', delay: '-2.5s' },
  { left: '62%', top: '92%', size: 2.5, duration: '8.1s', delay: '-3.5s' },
];

export function AtmosphereBackdrop({ theme }: AtmosphereBackdropProps) {
  const isStarlit = theme === 'starlit_gazing';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <img
        src={
          isStarlit
            ? '/src/assets/images/theme_starlit_gazing_1798350148082.jpg'
            : '/src/assets/images/theme_floating_crumbs_1798350147557.jpg'
        }
        alt=""
        className="h-full w-full object-cover opacity-90 transition-opacity duration-500"
      />
      <div
        className={
          isStarlit
            ? 'absolute inset-0 bg-[#0b1120]/45'
            : 'absolute inset-0 bg-[#f6f1e8]/45'
        }
      />

      {!isStarlit &&
        CRUMB_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="crumb-particle absolute rounded-full blur-[0.4px]"
            style={
              {
                left: p.left,
                top: p.top,
                width: `${p.size}px`,
                height: `${p.size}px`,
                backgroundColor: p.color,
                '--duration': p.duration,
                '--delay': p.delay,
              } as React.CSSProperties
            }
          />
        ))}

      {isStarlit &&
        STAR_PARTICLES.map((s, idx) => (
          <span
            key={idx}
            className="star-particle absolute rounded-full bg-[#f5e7c8]"
            style={
              {
                left: s.left,
                top: s.top,
                width: `${s.size}px`,
                height: `${s.size}px`,
                boxShadow: '0 0 8px rgba(245, 231, 200, 0.7)',
                '--duration': s.duration,
                '--delay': s.delay,
              } as React.CSSProperties
            }
          />
        ))}
    </div>
  );
}
