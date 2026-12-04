import { useRef } from 'react';
import type { KeyboardEvent, PointerEvent, WheelEvent } from 'react';

type FaderProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  orientation: 'vertical' | 'horizontal';
  /** Keyboard and wheel step. */
  step: number;
  /** Vertical faders: max at the bottom, as on a pitch slider. */
  invert?: boolean;
  fineScale?: number;
  resetTo?: number;
  /** The last 1.5% of travel lands exactly on the end stop. */
  format?: (v: number) => string;
  tip?: string;
  tour?: string;
  className?: string;
  children?: React.ReactNode;
  onChange: (value: number) => void;
};

/** One accessible slider for every fader on the hardware. */
export function Fader({ label, value, min, max, orientation, step, invert, fineScale = 0.1, resetTo, format, tip, tour, className = '', children, onChange }: FaderProps) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ start: number; value: number } | null>(null);
  const vertical = orientation === 'vertical';
  const range = max - min;
  const clamp = (v: number) => {
    const value = Math.max(min, Math.min(max, v));
    return value;
  };
  const towards = vertical ? (invert ? 1 : -1) : 1;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = track.current;
    if (!el) return;
    el.setPointerCapture(e.pointerId);
    const box = el.getBoundingClientRect();
    const onCap = (e.target as HTMLElement).classList.contains('fader-cap');
    if (!onCap) {
      const f = vertical ? (e.clientY - box.top) / box.height : (e.clientX - box.left) / box.width;
      const position = vertical && !invert ? 1 - f : f;
      onChange(clamp(min + position * range));
      drag.current = { start: vertical ? e.clientY : e.clientX, value: clamp(min + position * range) };
    } else {
      drag.current = { start: vertical ? e.clientY : e.clientX, value };
    }
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = track.current;
    if (!drag.current || !el) return;
    const box = el.getBoundingClientRect();
    const length = vertical ? box.height : box.width;
    const moved = (vertical ? e.clientY : e.clientX) - drag.current.start;
    const scale = e.shiftKey ? fineScale : 1;
    onChange(clamp(drag.current.value + (moved / length) * range * scale * towards));
  };
  const end = () => {
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const big = e.shiftKey ? 10 : 1;
    const moves: Record<string, number> = {
      ArrowUp: step * big * (invert ? -1 : 1),
      ArrowDown: -step * big * (invert ? -1 : 1),
      ArrowRight: step * big,
      ArrowLeft: -step * big,
    };
    if (moves[e.key] !== undefined) {
      e.preventDefault();
      onChange(clamp(value + moves[e.key]));
    } else if (e.key === 'Home' && resetTo !== undefined) {
      e.preventDefault();
      onChange(resetTo);
    }
  };
  const onWheel = (e: WheelEvent) => {
    if (document.activeElement !== e.currentTarget) return;
    onChange(clamp(value + (e.deltaY < 0 ? -step : step) * (invert ? 1 : -1)));
  };

  const fraction = (value - min) / range;
  const position = vertical && !invert ? 1 - fraction : fraction;
  const style = vertical ? { top: `${position * 100}%` } : { left: `${position * 100}%` };

  return (
    <div
      ref={track}
      className={`fader fader-${orientation} ${className}`}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Number(value.toFixed(2))}
      aria-valuetext={format ? format(value) : undefined}
      data-tip={tip ?? label}
      data-tour={tour}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={() => resetTo !== undefined && onChange(resetTo)}
      onKeyDown={onKeyDown}
      onWheel={onWheel}
    >
      <div className="fader-slot" />
      {children}
      <div className="fader-cap" style={style} />
    </div>
  );
}
