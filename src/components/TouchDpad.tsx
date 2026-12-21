import React, { useCallback, useRef, useState } from 'react';

interface TouchDpadProps {
  onAnalogChange: (x: number, z: number) => void;
}

export const TouchDpad: React.FC<TouchDpadProps> = ({ onAnalogChange }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const activePointerId = useRef<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const updateStick = useCallback(
    (clientX: number, clientY: number) => {
      const pad = padRef.current;
      if (!pad) return;

      const rect = pad.getBoundingClientRect();
      const centerX = rect.left + rect.width * 0.5;
      const centerY = rect.top + rect.height * 0.5;
      const maxRadius = rect.width * 0.34;

      const rawDx = clientX - centerX;
      const rawDy = clientY - centerY;
      const dist = Math.hypot(rawDx, rawDy);

      const clampedDist = Math.min(dist, maxRadius);
      const angle = Math.atan2(rawDy, rawDx);
      const knobX = dist > 0.001 ? Math.cos(angle) * clampedDist : 0;
      const knobY = dist > 0.001 ? Math.sin(angle) * clampedDist : 0;

      if (knobRef.current) {
        knobRef.current.style.transform = `translate3d(${knobX.toFixed(1)}px, ${knobY.toFixed(1)}px, 0)`;
      }

      const normMag = maxRadius > 0 ? clampedDist / maxRadius : 0;
      if (normMag < 0.12) {
        onAnalogChange(0, 0);
        return;
      }

      const scaledMag = (normMag - 0.12) / 0.88;
      onAnalogChange(Math.cos(angle) * scaledMag, Math.sin(angle) * scaledMag);
    },
    [onAnalogChange]
  );

  const resetStick = useCallback(() => {
    activePointerId.current = null;
    setIsDragging(false);
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate3d(0px, 0px, 0px)';
    }
    onAnalogChange(0, 0);
  }, [onAnalogChange]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (activePointerId.current !== null) return;
    activePointerId.current = e.pointerId;
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateStick(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    resetStick();
  };

  return (
    <div className="pointer-events-auto relative flex items-center justify-center">
      <div
        ref={padRef}
        role="application"
        aria-label="Cần điều khiển di chuyển 360 độ"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onLostPointerCapture={resetStick}
        onContextMenu={(e) => e.preventDefault()}
        className={`relative flex h-28 w-28 items-center justify-center rounded-full border shadow-xl transition-colors touch-none select-none sm:h-32 sm:w-32 ${
          isDragging
            ? 'border-amber-300/60 bg-[#1c140e]/90'
            : 'border-amber-200/25 bg-[#120d0a]/82 hover:border-amber-300/45'
        }`}
      >
        {/* Subtle 360° compass ring & 8-way tick markers */}
        <div className="pointer-events-none absolute inset-2.5 rounded-full border border-amber-300/15" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
          <span
            key={deg}
            aria-hidden="true"
            style={{ transform: `rotate(${deg}deg)` }}
            className="pointer-events-none absolute inset-1.5 flex items-start justify-center"
          >
            <span
              className={`block rounded-full ${
                deg % 90 === 0 ? 'h-2 w-0.5 bg-amber-300/45' : 'h-1 w-0.5 bg-amber-200/22'
              }`}
            />
          </span>
        ))}

        {/* Movable analog thumb knob */}
        <div
          ref={knobRef}
          className={`pointer-events-none flex h-12 w-12 items-center justify-center rounded-full border shadow-lg transition-colors duration-100 will-change-transform sm:h-13 sm:w-13 ${
            isDragging
              ? 'border-amber-200 bg-amber-400 shadow-amber-500/30'
              : 'border-amber-300/45 bg-[#291e16]/95'
          }`}
        >
          <span
            className={`h-3.5 w-3.5 rounded-full transition-colors ${
              isDragging ? 'bg-stone-950/60' : 'bg-amber-300/55'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
