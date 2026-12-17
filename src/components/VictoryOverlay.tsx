import React, { useState } from 'react';
import { Award, Eye, EyeOff, RotateCcw } from 'lucide-react';

interface VictoryOverlayProps {
  onRestart: () => void;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({ onRestart }) => {
  const [compact, setCompact] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-30 flex flex-col items-center px-4">
      {compact ? (
        <div className="pointer-events-auto flex items-center gap-3 rounded-xl border border-amber-300/30 bg-[#140f0c]/90 px-4 py-2.5 shadow-xl">
          <span className="text-sm font-medium text-amber-100">
            Hoàn thành 10/10 câu hỏi
          </span>
          <button
            type="button"
            onClick={() => setCompact(false)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-medium text-stone-100 hover:bg-white/15 whitespace-nowrap"
          >
            <Eye className="h-3.5 w-3.5" />
            Hiện bảng chúc mừng
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-stone-950 hover:bg-amber-300 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Chơi lại
          </button>
        </div>
      ) : (
        <div className="pointer-events-auto animate-modal-rise w-full max-w-lg rounded-2xl border border-amber-300/35 bg-[#16100c]/92 p-5 text-center text-stone-100 shadow-2xl">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-amber-400/20 text-amber-300">
            <Award className="h-6 w-6" />
          </div>
          <h2 className="font-display mt-2.5 text-xl font-semibold text-amber-50 sm:text-2xl">
            Chúc mừng bạn đã hoàn thành hành trình!
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-stone-300">
            Bạn đã khám phá trọn vẹn 10/10 di sản văn hóa Nhà Rông giữa rừng đại ngàn Tây Nguyên.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => setCompact(true)}
              className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 py-2 text-sm font-medium text-stone-100 transition-colors hover:bg-white/15 whitespace-nowrap"
            >
              <EyeOff className="h-4 w-4" />
              Ngắm pháo hoa bảy màu
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2 text-sm font-semibold text-stone-950 transition-colors hover:bg-amber-300 whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              Khám phá lại
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
