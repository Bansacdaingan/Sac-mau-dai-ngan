import React from 'react';
import { Play, RotateCcw } from 'lucide-react';
import { soundManager } from '../engine/audio';

interface PauseModalProps {
  completedCount: number;
  onResume: () => void;
  onRestart: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  completedCount,
  onResume,
  onRestart,
}) => {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="animate-modal-rise w-full max-w-md rounded-2xl border border-amber-200/20 bg-[#1a130e] p-6 text-stone-100 shadow-2xl">
        <h2 id="pause-title" className="font-display text-2xl font-semibold text-amber-50">
          Tạm dừng hành trình
        </h2>
        <p className="mt-2 text-sm text-stone-300 tabular-nums">
          Tiến trình hiện tại: {completedCount}/10 câu hỏi văn hóa đã hoàn thành.
        </p>

        <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-black/25 p-4 text-sm text-stone-300">
          <p className="font-medium text-amber-200">Hướng dẫn điều khiển</p>
          <p>Máy tính: Phím W, A, S, D hoặc các phím mũi tên để di chuyển; phím E hoặc Space để tương tác.</p>
          <p>Cảm ứng / Chuột: Kéo cần điều khiển ở góc dưới bên trái để đi mọi hướng và bấm nút Tương tác bên phải.</p>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
          <button
            type="button"
            onClick={() => {
              soundManager.playClickSfx();
              onResume();
            }}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-sm font-semibold text-stone-950 transition-colors hover:bg-amber-300 whitespace-nowrap"
          >
            <Play className="h-4 w-4" />
            Tiếp tục
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-medium text-stone-100 transition-colors hover:bg-white/10 whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            Chơi lại từ đầu
          </button>
        </div>
      </div>
    </div>
  );
};
