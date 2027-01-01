import { useCallback, useRef, useState, type PointerEvent } from 'react';

interface PatternLockPadProps {
  onComplete: (sequence: number[]) => void;
  error?: boolean;
  disabled?: boolean;
}

const DOT_POSITIONS: Array<{ id: number; x: number; y: number }> = [
  { id: 0, x: 50, y: 50 },
  { id: 1, x: 150, y: 50 },
  { id: 2, x: 250, y: 50 },
  { id: 3, x: 50, y: 150 },
  { id: 4, x: 150, y: 150 },
  { id: 5, x: 250, y: 150 },
  { id: 6, x: 50, y: 250 },
  { id: 7, x: 150, y: 250 },
  { id: 8, x: 250, y: 250 },
];

export function PatternLockPad({
  onComplete,
  error = false,
  disabled = false,
}: PatternLockPadProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const draggingRef = useRef(false);
  const selectedRef = useRef<number[]>([]);

  const getSvgPoint = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * 300,
      y: ((clientY - rect.top) / rect.height) * 300,
    };
  }, []);

  const findHitDot = useCallback((x: number, y: number): number | null => {
    for (const dot of DOT_POSITIONS) {
      const dx = x - dot.x;
      const dy = y - dot.y;
      if (dx * dx + dy * dy <= 34 * 34) {
        return dot.id;
      }
    }
    return null;
  }, []);

  const appendDot = useCallback((id: number) => {
    if (selectedRef.current.includes(id)) return;
    const next = [...selectedRef.current, id];
    selectedRef.current = next;
    setSelected(next);
    try {
      navigator.vibrate?.(8);
    } catch {
      // Vibration unavailable
    }
  }, []);

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    e.preventDefault();
    svgRef.current?.setPointerCapture?.(e.pointerId);
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    draggingRef.current = true;
    selectedRef.current = [];
    setSelected([]);
    setPointerPos(pt);
    const hit = findHitDot(pt.x, pt.y);
    if (hit !== null) {
      appendDot(hit);
    }
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!draggingRef.current || disabled) return;
    e.preventDefault();
    const pt = getSvgPoint(e.clientX, e.clientY);
    if (!pt) return;
    setPointerPos(pt);
    const hit = findHitDot(pt.x, pt.y);
    if (hit !== null) {
      appendDot(hit);
    }
  };

  const finishDrag = () => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setPointerPos(null);
    const seq = selectedRef.current;
    if (seq.length > 0) {
      onComplete(seq);
    }
    window.setTimeout(() => {
      if (!draggingRef.current) {
        selectedRef.current = [];
        setSelected([]);
      }
    }, 280);
  };

  const strokeColor = error ? '#e11d48' : 'var(--th-accent)';

  const linePoints = selected
    .map((id) => {
      const p = DOT_POSITIONS[id];
      return `${p.x},${p.y}`;
    })
    .join(' ');

  const lastDot = selected.length > 0 ? DOT_POSITIONS[selected[selected.length - 1]] : null;

  return (
    <div className="flex items-center justify-center select-none" dir="ltr">
      <svg
        ref={svgRef}
        viewBox="0 0 300 300"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={finishDrag}
        className={`w-[248px] h-[248px] touch-none select-none cursor-pointer ${
          disabled ? 'opacity-50 pointer-events-none' : ''
        }`}
        role="application"
        aria-label="Pattern lock grid"
      >
        {selected.length > 1 && (
          <polyline
            points={linePoints}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.85"
          />
        )}
        {lastDot && pointerPos && (
          <line
            x1={lastDot.x}
            y1={lastDot.y}
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={strokeColor}
            strokeWidth="4.5"
            strokeLinecap="round"
            opacity="0.55"
          />
        )}
        {DOT_POSITIONS.map((dot) => {
          const active = selected.includes(dot.id);
          return (
            <g key={dot.id}>
              <circle
                cx={dot.x}
                cy={dot.y}
                r={active ? 26 : 22}
                fill={active ? (error ? 'rgba(225,29,72,0.18)' : 'var(--th-accent-soft)') : 'transparent'}
                stroke={active ? strokeColor : 'var(--th-border)'}
                strokeWidth={active ? 2.5 : 1.5}
              />
              <circle
                cx={dot.x}
                cy={dot.y}
                r={active ? 9 : 7}
                fill={active ? strokeColor : 'var(--th-text-muted)'}
                opacity={active ? 1 : 0.6}
              />
            </g>
          );
        })}
      </svg>
    </div>
  );
}
