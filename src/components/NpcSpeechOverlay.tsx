import { forwardRef, useImperativeHandle, useRef } from 'react';
import { ProjectedBubble } from '../types/game';

export interface NpcSpeechOverlayHandle {
  updateBubbles: (bubbles: ProjectedBubble[]) => void;
}

export const NpcSpeechOverlay = forwardRef<NpcSpeechOverlayHandle>(
  function NpcSpeechOverlay(_props, ref) {
    const slot0Ref = useRef<HTMLDivElement | null>(null);
    const slot1Ref = useRef<HTMLDivElement | null>(null);
    const text0Ref = useRef<HTMLParagraphElement | null>(null);
    const text1Ref = useRef<HTMLParagraphElement | null>(null);
    const tag0Ref = useRef<HTMLSpanElement | null>(null);
    const tag1Ref = useRef<HTMLSpanElement | null>(null);

    useImperativeHandle(ref, () => ({
      updateBubbles: (bubbles: ProjectedBubble[]) => {
        const slots = [
          { box: slot0Ref.current, text: text0Ref.current, tag: tag0Ref.current },
          { box: slot1Ref.current, text: text1Ref.current, tag: tag1Ref.current },
        ];

        const vw = window.innerWidth;
        const vh = window.innerHeight;

        // Slight vertical separation if two active bubbles overlap horizontally
        let adjustedY1 = bubbles[1]?.y ?? 0;
        if (bubbles.length >= 2) {
          const dx = Math.abs(bubbles[0].x - bubbles[1].x);
          const dy = Math.abs(bubbles[0].y - bubbles[1].y);
          if (dx < 165 && dy < 52) {
            adjustedY1 = bubbles[0].y - 54;
          }
        }

        for (let i = 0; i < 2; i++) {
          const slot = slots[i];
          if (!slot.box || !slot.text || !slot.tag) continue;

          const b = bubbles[i];
          if (!b || b.opacity <= 0.01) {
            slot.box.style.opacity = '0';
            slot.box.style.visibility = 'hidden';
            continue;
          }

          const clampedX = Math.max(96, Math.min(vw - 96, b.x));
          const rawY = i === 1 ? adjustedY1 : b.y;
          const clampedY = Math.max(82, Math.min(vh - 90, rawY));

          slot.box.style.visibility = 'visible';
          slot.box.style.opacity = b.opacity.toFixed(3);
          slot.box.style.transform = `translate3d(${clampedX.toFixed(1)}px, ${clampedY.toFixed(1)}px, 0) translate(-50%, -100%)`;

          if (slot.text.textContent !== b.text) {
            slot.text.textContent = b.text;
          }
          const label = b.isFemale ? 'Nữ' : 'Nam';
          if (slot.tag.textContent !== label) {
            slot.tag.textContent = label;
            slot.tag.className = b.isFemale
              ? 'text-[10px] font-semibold uppercase tracking-wider text-rose-300'
              : 'text-[10px] font-semibold uppercase tracking-wider text-amber-300';
          }
        }
      },
    }));

    return (
      <div className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            ref={idx === 0 ? slot0Ref : slot1Ref}
            className="invisible fixed left-0 top-0 max-w-[215px] opacity-0 will-change-transform"
          >
            <div className="relative rounded-xl border border-amber-300/35 bg-[#16100c]/88 px-3 py-1.5 shadow-lg backdrop-blur-sm">
              <div className="flex items-center gap-1.5">
                <span
                  ref={idx === 0 ? tag0Ref : tag1Ref}
                  className="text-[10px] font-semibold uppercase tracking-wider text-amber-300"
                />
              </div>
              <p
                ref={idx === 0 ? text0Ref : text1Ref}
                className="mt-0.5 text-xs leading-snug font-medium text-amber-50"
              />
              <div className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-r border-b border-amber-300/35 bg-[#16100c]/88" />
            </div>
          </div>
        ))}
      </div>
    );
  }
);
