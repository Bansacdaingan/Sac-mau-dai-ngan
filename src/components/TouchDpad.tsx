import React, { useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import { DirectionInput } from '../types/game';

interface TouchDpadProps {
  onDirectionChange: (dir: keyof DirectionInput, pressed: boolean) => void;
}

interface PadButtonProps {
  dir: keyof DirectionInput;
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onPress: (dir: keyof DirectionInput, pressed: boolean) => void;
}

function PadButton({ dir, label, icon, active, onPress }: PadButtonProps) {
  const handleDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }
    onPress(dir, true);
  };

  const handleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onPress(dir, false);
  };

  return (
    <button
      type="button"
      aria-label={label}
      onPointerDown={handleDown}
      onPointerUp={handleUp}
      onPointerCancel={handleUp}
      onLostPointerCapture={() => onPress(dir, false)}
      onContextMenu={(e) => e.preventDefault()}
      className={`flex h-12 w-12 sm:h-13 sm:w-13 items-center justify-center rounded-xl border transition-transform duration-100 touch-none select-none focus-visible:outline-2 focus-visible:outline-amber-400 ${
        active
          ? 'scale-92 border-amber-400 bg-amber-500 text-stone-950 shadow-lg shadow-amber-500/25'
          : 'border-amber-200/25 bg-[#1b140f]/90 text-amber-100 hover:bg-[#2a1f17]/95'
      }`}
    >
      {icon}
    </button>
  );
}

export const TouchDpad: React.FC<TouchDpadProps> = ({ onDirectionChange }) => {
  const [pressed, setPressed] = useState<DirectionInput>({
    up: false,
    down: false,
    left: false,
    right: false,
  });

  const handlePress = (dir: keyof DirectionInput, isDown: boolean) => {
    setPressed((prev) => {
      if (prev[dir] === isDown) return prev;
      return { ...prev, [dir]: isDown };
    });
    onDirectionChange(dir, isDown);
  };

  return (
    <div
      className="pointer-events-auto grid grid-cols-3 grid-rows-3 gap-1.5 rounded-2xl border border-amber-200/15 bg-[#120d0a]/80 p-2 shadow-xl"
      role="group"
      aria-label="Điều khiển di chuyển bốn hướng"
    >
      <div />
      <PadButton
        dir="up"
        label="Tiến lên phía trước"
        icon={<ArrowUp className="h-5 w-5" />}
        active={pressed.up}
        onPress={handlePress}
      />
      <div />
      <PadButton
        dir="left"
        label="Đi sang trái"
        icon={<ArrowLeft className="h-5 w-5" />}
        active={pressed.left}
        onPress={handlePress}
      />
      <div className="flex items-center justify-center">
        <div className="h-3 w-3 rounded-full bg-amber-400/30" />
      </div>
      <PadButton
        dir="right"
        label="Đi sang phải"
        icon={<ArrowRight className="h-5 w-5" />}
        active={pressed.right}
        onPress={handlePress}
      />
      <div />
      <PadButton
        dir="down"
        label="Đi lùi về sau"
        icon={<ArrowDown className="h-5 w-5" />}
        active={pressed.down}
        onPress={handlePress}
      />
      <div />
    </div>
  );
};
