import React from 'react';
import { BookOpen, Compass, Keyboard, Moon, Smartphone, Volume2, X } from 'lucide-react';

interface GuideModalProps {
  onClose: () => void;
}

export const GuideModal: React.FC<GuideModalProps> = ({ onClose }) => {
  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="guide-title"
    >
      <div className="animate-modal-rise flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-amber-200/20 bg-[#1a130e] text-stone-100 shadow-2xl">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-gradient-to-r from-amber-950/60 to-[#1a130e] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 shrink-0 text-amber-300" />
            <h2 id="guide-title" className="font-display text-xl font-semibold text-amber-50 sm:text-2xl">
              Hướng dẫn chơi
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-stone-200 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="quiz-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain touch-pan-y px-6 py-5 text-sm leading-relaxed text-stone-300">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-amber-200">
              <Compass className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Mục tiêu hành trình</span>
            </div>
            <p>
              1. Tiến lại gần bậc thang trước <strong className="text-amber-100">Cửa Chính Nhà Rông</strong> và bấm Tương tác để trả lời câu hỏi mở đầu.
            </p>
            <p>
              2. Khi cửa mở, bước vào trong Nhà Rông để khám phá đủ <strong className="text-amber-100">10/10 câu hỏi di sản</strong>: Đàn T’rưng, Cồng Chiêng, Nông cụ, Thổ cẩm và Bếp lửa thiêng.
            </p>
          </div>

          <div className="h-px bg-white/10" />

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-amber-200">
              <Keyboard className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Điều khiển trên máy tính</span>
            </div>
            <p>
              Dùng các phím <strong className="text-amber-100">W, A, S, D</strong> hoặc <strong className="text-amber-100">4 phím mũi tên</strong> để di chuyển 4 hướng.
            </p>
            <p>
              Nhấn <strong className="text-amber-100">E</strong> hoặc <strong className="text-amber-100">Space</strong> khi đứng gần hiện vật để mở câu hỏi; nhấn <strong className="text-amber-100">Esc</strong> để đóng bảng hoặc tạm dừng.
            </p>
          </div>

          <div className="h-px bg-white/10" />

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-amber-200">
              <Smartphone className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Điều khiển cảm ứng &amp; chuột</span>
            </div>
            <p>
              Kéo nhẹ <strong className="text-amber-100">cần điều khiển</strong> ở góc dưới bên trái theo mọi hướng để di chuyển tự do và bấm nút <strong className="text-amber-100">Tương tác / Bước vào Nhà Rông</strong> ở góc dưới bên phải.
            </p>
          </div>

          <div className="h-px bg-white/10" />

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 font-semibold text-amber-200">
              <Moon className="h-4 w-4 shrink-0 text-amber-300" />
              <span>Ngày / Đêm &amp; Âm thanh</span>
            </div>
            <p className="flex items-start gap-2">
              <span>
                Bấm nút Mặt trời / Mặt trăng ở góc trên bên phải để chuyển đổi cảnh Ngày và Đêm hội lửa trại, hoặc dùng nút{' '}
                <Volume2 className="inline h-3.5 w-3.5 text-amber-300" /> cùng thanh trượt âm lượng để bật / tắt và điều chỉnh âm thanh.
              </span>
            </p>
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={onClose}
              className="w-full rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-stone-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-white"
            >
              Đã hiểu, bắt đầu khám phá
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
