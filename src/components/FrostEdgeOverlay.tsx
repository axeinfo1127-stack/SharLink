import { useTheme } from '../lib/theme';

const SNOW_DOTS = [
  { left: '3%', size: 4, delay: '-1.2s', duration: '9.5s', driftX: '24px', opacity: 0.9 },
  { left: '8%', size: 6, delay: '-4.8s', duration: '11.4s', driftX: '-28px', opacity: 0.95 },
  { left: '13%', size: 3.5, delay: '-2.1s', duration: '13.2s', driftX: '18px', opacity: 0.78 },
  { left: '18%', size: 5.5, delay: '-7.3s', duration: '10.6s', driftX: '-22px', opacity: 0.92 },
  { left: '23%', size: 4, delay: '-0.5s', duration: '12.1s', driftX: '26px', opacity: 0.86 },
  { left: '28%', size: 6.5, delay: '-6.0s', duration: '9.8s', driftX: '-30px', opacity: 0.95 },
  { left: '34%', size: 3.5, delay: '-3.4s', duration: '14.0s', driftX: '16px', opacity: 0.75 },
  { left: '39%', size: 5, delay: '-8.9s', duration: '10.9s', driftX: '28px', opacity: 0.88 },
  { left: '44%', size: 4.5, delay: '-1.7s', duration: '12.6s', driftX: '-20px', opacity: 0.85 },
  { left: '49%', size: 6, delay: '-5.2s', duration: '9.4s', driftX: '24px', opacity: 0.94 },
  { left: '54%', size: 3.5, delay: '-9.6s', duration: '13.8s', driftX: '-18px', opacity: 0.76 },
  { left: '59%', size: 5.5, delay: '-2.8s', duration: '11.1s', driftX: '30px', opacity: 0.92 },
  { left: '64%', size: 4, delay: '-6.7s', duration: '12.4s', driftX: '-24px', opacity: 0.84 },
  { left: '70%', size: 6.5, delay: '-0.9s', duration: '10.2s', driftX: '22px', opacity: 0.96 },
  { left: '75%', size: 4, delay: '-4.1s', duration: '13.1s', driftX: '-26px', opacity: 0.82 },
  { left: '80%', size: 5, delay: '-8.2s', duration: '10.8s', driftX: '20px', opacity: 0.9 },
  { left: '86%', size: 3.5, delay: '-3.0s', duration: '14.3s', driftX: '-18px', opacity: 0.78 },
  { left: '91%', size: 6, delay: '-5.9s', duration: '9.7s', driftX: '-28px', opacity: 0.94 },
  { left: '96%', size: 4.5, delay: '-1.4s', duration: '11.9s', driftX: '-22px', opacity: 0.86 },
  { left: '11%', size: 3, delay: '-10.5s', duration: '15.0s', driftX: '14px', opacity: 0.7 },
  { left: '26%', size: 3.5, delay: '-11.8s', duration: '14.6s', driftX: '-16px', opacity: 0.72 },
  { left: '47%', size: 3, delay: '-7.9s', duration: '15.2s', driftX: '18px', opacity: 0.68 },
  { left: '67%', size: 3.5, delay: '-12.2s', duration: '14.8s', driftX: '-15px', opacity: 0.72 },
  { left: '83%', size: 3, delay: '-9.1s', duration: '15.4s', driftX: '-14px', opacity: 0.7 },
] as const;

const SNOW_CRYSTALS = [
  { left: '9%', size: 15, delay: '-2.0s', duration: '12.5s', spin: '16s', driftX: '32px', opacity: 0.94 },
  { left: '22%', size: 11, delay: '-7.5s', duration: '14.2s', spin: '20s', driftX: '-26px', opacity: 0.84 },
  { left: '36%', size: 16, delay: '-4.2s', duration: '11.8s', spin: '14s', driftX: '34px', opacity: 0.96 },
  { left: '51%', size: 12, delay: '-9.8s', duration: '13.6s', spin: '18s', driftX: '-30px', opacity: 0.88 },
  { left: '65%', size: 15, delay: '-1.3s', duration: '12.2s', spin: '15s', driftX: '28px', opacity: 0.92 },
  { left: '78%', size: 11, delay: '-6.4s', duration: '14.8s', spin: '22s', driftX: '-32px', opacity: 0.84 },
  { left: '90%', size: 14, delay: '-3.6s', duration: '12.9s', spin: '17s', driftX: '-26px', opacity: 0.9 },
] as const;

/**
 * Non-interactive luminous snow-blue cracked ice frame with dual-tone glacier
 * refraction cracks (deep sky shadow + diamond white edge), delicate 4-point
 * crystal star glints, subtle corner snowflake accents, gentle sheen sweep,
 * and drifting frost flecks.
 */
export function FrostEdgeOverlay() {
  const { theme } = useTheme();
  if (theme !== 'frost') return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-[150] overflow-hidden select-none frost-frame-root"
    >
      {/* Luminous snow-white & icy-blue border halo with gentle breathing pulse */}
      <div className="absolute inset-0 frost-rim-halo" />

      {/* Crisp frosted condensation glow at top and bottom edges */}
      <div
        className="absolute inset-x-0 top-0 h-16 sm:h-20"
        style={{
          background:
            'linear-gradient(180deg, rgba(255, 255, 255, 0.72) 0%, rgba(186, 230, 253, 0.28) 46%, transparent 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-14 sm:h-16"
        style={{
          background:
            'linear-gradient(0deg, rgba(255, 255, 255, 0.62) 0%, rgba(165, 224, 252, 0.24) 48%, transparent 100%)',
        }}
      />

      {/* Smooth moving diamond specular sheen across the top frosted edge */}
      <div className="absolute inset-x-0 top-0 h-20 overflow-hidden">
        <div className="frost-sheen-sweep absolute inset-y-0 -left-1/2 w-1/2" />
      </div>

      {/* Top-right carved glacier ice cracks + delicate crystal star glints */}
      <svg
        viewBox="0 0 320 135"
        fill="none"
        className="absolute top-0 right-0 w-56 h-24 sm:w-80 sm:h-32"
      >
        {/* Subtle carved shadow stroke for 3D depth on light snow-blue */}
        <g stroke="rgba(2, 114, 174, 0.24)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M254 0 L240 16 L224 27 L206 43 L188 55" strokeWidth="4.2" />
          <path d="M292 0 L276 18 L258 31 L239 48 L226 57" strokeWidth="3.4" />
          <path d="M320 20 L296 28 L276 18" strokeWidth="2.4" />
          <path d="M240 16 L248 29 M206 43 L198 54" strokeWidth="2" />
        </g>
        {/* Crisp diamond-white fracture highlights */}
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M254 0 L240 16 L224 27 L206 43 L188 55" stroke="rgba(255,255,255,0.98)" strokeWidth="1.9" />
          <path d="M292 0 L276 18 L258 31 L239 48 L226 57" stroke="rgba(255,255,255,0.94)" strokeWidth="1.5" />
          <path d="M320 20 L296 28 L276 18" stroke="rgba(255,255,255,0.88)" strokeWidth="1.15" />
          <path d="M240 16 L248 29 M206 43 L198 54" stroke="rgba(255,255,255,0.82)" strokeWidth="1" />
        </g>
        {/* Delicate 6-point ice crystal silhouette */}
        <g transform="translate(274 52)" stroke="rgba(255,255,255,0.72)" strokeWidth="1.1" strokeLinecap="round">
          <path d="M0 -11 L0 11 M-9.5 -5.5 L9.5 5.5 M-9.5 5.5 L9.5 -5.5" />
          <path d="M0 -11 L-2.6 -7.8 M0 -11 L2.6 -7.8 M0 11 L-2.6 7.8 M0 11 L2.6 7.8" opacity="0.7" />
        </g>
        {/* 4-point twinkling crystal glints */}
        <path
          d="M188 49 L189.6 53.4 L194 55 L189.6 56.6 L188 61 L186.4 56.6 L182 55 L186.4 53.4 Z"
          fill="#ffffff"
          className="frost-sparkle frost-sparkle-1"
        />
        <path
          d="M226 52 L227.3 55.7 L231 57 L227.3 58.3 L226 62 L224.7 58.3 L221 57 L224.7 55.7 Z"
          fill="#f0f9ff"
          className="frost-sparkle frost-sparkle-2"
        />
        <circle cx="254" cy="5" r="2" fill="#ffffff" className="frost-sparkle frost-sparkle-3" />
        <circle cx="215" cy="36" r="1.4" fill="rgba(255,255,255,0.95)" />
        <circle cx="268" cy="24" r="1.4" fill="rgba(255,255,255,0.92)" />
      </svg>

      {/* Top-left delicate frost chip fracture & subtle snowflake */}
      <svg
        viewBox="0 0 220 100"
        fill="none"
        className="absolute top-0 left-0 w-40 h-20 sm:w-56 sm:h-24"
      >
        <g stroke="rgba(2, 114, 174, 0.22)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 18 L24 22 L42 15 L62 28" strokeWidth="3.2" />
          <path d="M42 15 L49 0 M24 22 L18 35" strokeWidth="2.1" />
        </g>
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 18 L24 22 L42 15 L62 28" stroke="rgba(255,255,255,0.96)" strokeWidth="1.45" />
          <path d="M42 15 L49 0 M24 22 L18 35" stroke="rgba(255,255,255,0.84)" strokeWidth="1.05" />
        </g>
        <g transform="translate(34 52)" stroke="rgba(255,255,255,0.62)" strokeWidth="1" strokeLinecap="round">
          <path d="M0 -8 L0 8 M-7 -4 L7 4 M-7 4 L7 -4" />
        </g>
        <path
          d="M42 10 L43.2 13.8 L47 15 L43.2 16.2 L42 20 L40.8 16.2 L37 15 L40.8 13.8 Z"
          fill="#ffffff"
          className="frost-sparkle frost-sparkle-2"
        />
        <circle cx="62" cy="28" r="1.6" fill="#ffffff" className="frost-sparkle frost-sparkle-3" />
      </svg>

      {/* Bottom-left jagged ice fissure */}
      <svg
        viewBox="0 0 240 90"
        fill="none"
        className="absolute bottom-0 left-0 w-44 h-16 sm:w-64 sm:h-24"
      >
        <g stroke="rgba(2, 114, 174, 0.22)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 54 L28 58 L46 66 L72 62" strokeWidth="3.2" />
          <path d="M114 90 L108 66 L96 46" strokeWidth="3" />
        </g>
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M0 54 L28 58 L46 66 L72 62" stroke="rgba(255,255,255,0.96)" strokeWidth="1.5" />
          <path d="M114 90 L108 66 L96 46" stroke="rgba(255,255,255,0.92)" strokeWidth="1.4" />
        </g>
        <path
          d="M46 61 L47.2 64.8 L51 66 L47.2 67.2 L46 71 L44.8 67.2 L41 66 L44.8 64.8 Z"
          fill="#ffffff"
          className="frost-sparkle frost-sparkle-1"
        />
        <circle cx="108" cy="66" r="1.7" fill="#ffffff" className="frost-sparkle frost-sparkle-3" />
        <circle cx="88" cy="70" r="1.2" fill="rgba(255,255,255,0.9)" />
      </svg>

      {/* Bottom-right short diagonal fracture */}
      <svg
        viewBox="0 0 220 90"
        fill="none"
        className="absolute bottom-0 right-0 w-40 h-16 sm:w-56 sm:h-24"
      >
        <g stroke="rgba(2, 114, 174, 0.2)" strokeLinecap="round" strokeLinejoin="round">
          <path d="M220 48 L192 56 L170 68 L152 90" strokeWidth="3" />
          <path d="M192 56 L184 42" strokeWidth="2" />
        </g>
        <g strokeLinecap="round" strokeLinejoin="round">
          <path d="M220 48 L192 56 L170 68 L152 90" stroke="rgba(255,255,255,0.94)" strokeWidth="1.4" />
          <path d="M192 56 L184 42" stroke="rgba(255,255,255,0.82)" strokeWidth="1" />
        </g>
        <path
          d="M192 51 L193.2 54.8 L197 56 L193.2 57.2 L192 61 L190.8 57.2 L187 56 L190.8 54.8 Z"
          fill="#ffffff"
          className="frost-sparkle frost-sparkle-2"
        />
        <circle cx="170" cy="68" r="1.4" fill="#ffffff" className="frost-sparkle frost-sparkle-1" />
      </svg>

      {/* Layered continuous snowfall (soft snowballs + rotating crystal snowflakes) */}
      {SNOW_DOTS.map((f, idx) => (
        <span
          key={`dot-${idx}`}
          className="frost-drift-fleck absolute top-0 rounded-full bg-white"
          style={
            {
              left: f.left,
              width: `${f.size}px`,
              height: `${f.size}px`,
              animationDelay: f.delay,
              animationDuration: f.duration,
              '--frost-drift-x': f.driftX,
              '--frost-flake-opacity': String(f.opacity),
              boxShadow: '0 0 6px rgba(255, 255, 255, 0.98), 0 1px 4px rgba(2, 132, 199, 0.34)',
            } as React.CSSProperties
          }
        />
      ))}

      {SNOW_CRYSTALS.map((c, idx) => (
        <span
          key={`crystal-${idx}`}
          className="frost-drift-fleck absolute top-0"
          style={
            {
              left: c.left,
              width: `${c.size}px`,
              height: `${c.size}px`,
              animationDelay: c.delay,
              animationDuration: c.duration,
              '--frost-drift-x': c.driftX,
              '--frost-flake-opacity': String(c.opacity),
            } as React.CSSProperties
          }
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="frost-snow-crystal-inner w-full h-full"
            style={{
              animationDuration: c.spin,
              filter: 'drop-shadow(0 1px 2px rgba(2, 132, 199, 0.32))',
            }}
          >
            <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round">
              <path d="M12 2 V22 M3.34 7 L20.66 17 M3.34 17 L20.66 7" />
              <path d="M12 5 L9.5 3 M12 5 L14.5 3 M12 19 L9.5 21 M12 19 L14.5 21" strokeWidth="1.3" />
              <path d="M5.8 8.4 L4.2 10.6 M5.8 8.4 L6.4 5.8 M18.2 15.6 L19.8 13.4 M18.2 15.6 L17.6 18.2" strokeWidth="1.3" />
              <path d="M5.8 15.6 L6.4 18.2 M5.8 15.6 L4.2 13.4 M18.2 8.4 L17.6 5.8 M18.2 8.4 L19.8 10.6" strokeWidth="1.3" />
            </g>
          </svg>
        </span>
      ))}
    </div>
  );
}
