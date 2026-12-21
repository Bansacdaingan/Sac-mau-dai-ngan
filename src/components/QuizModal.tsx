import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, HelpCircle, Sparkles, X } from 'lucide-react';
import { soundManager } from '../engine/audio';
import { CulturalQuestion, EffectType } from '../types/game';

interface QuizModalProps {
  question: CulturalQuestion;
  alreadyCompleted: boolean;
  isFinalStep?: boolean;
  onCorrectAnswer: (questionId: CulturalQuestion['id']) => void;
  onClose: () => void;
}

const EFFECT_STYLES: Record<
  EffectType,
  { accentText: string; accentBorder: string; headerBg: string; motifLabel: string }
> = {
  door: {
    accentText: 'text-amber-300',
    accentBorder: 'border-amber-400/40',
    headerBg: 'from-amber-900/50 to-[#1f1610]',
    motifLabel: 'Ánh sáng ngưỡng cửa Nhà Rông',
  },
  trung: {
    accentText: 'text-yellow-300',
    accentBorder: 'border-yellow-400/40',
    headerBg: 'from-yellow-900/45 to-[#1f1610]',
    motifLabel: 'Nhịp tre nứa Đàn T’rưng',
  },
  gong: {
    accentText: 'text-orange-300',
    accentBorder: 'border-orange-400/40',
    headerBg: 'from-orange-900/45 to-[#1f1610]',
    motifLabel: 'Sóng âm Cồng Chiêng',
  },
  tools: {
    accentText: 'text-amber-200',
    accentBorder: 'border-amber-300/35',
    headerBg: 'from-stone-800/70 to-[#1f1610]',
    motifLabel: 'Ánh ấm lao động nương rẫy',
  },
  brocade: {
    accentText: 'text-rose-300',
    accentBorder: 'border-rose-400/40',
    headerBg: 'from-rose-950/55 to-[#1f1610]',
    motifLabel: 'Đường nét hoa văn Thổ Cẩm',
  },
  architecture: {
    accentText: 'text-orange-200',
    accentBorder: 'border-orange-400/45',
    headerBg: 'from-amber-950/60 to-[#1f1610]',
    motifLabel: 'Hơi ấm bếp lửa thiêng',
  },
};

function shuffleOptionIndices(count: number): number[] {
  const arr = Array.from({ length: count }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export const QuizModal: React.FC<QuizModalProps> = ({
  question,
  alreadyCompleted,
  isFinalStep = false,
  onCorrectAnswer,
  onClose,
}) => {
  const [shuffledOrder, setShuffledOrder] = useState<number[]>(() =>
    shuffleOptionIndices(question.options.length)
  );
  const [selectedPos, setSelectedPos] = useState<number | null>(null);
  const [isCorrect, setIsCorrect] = useState(alreadyCompleted);
  const [showWrongHint, setShowWrongHint] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const nextOrder = shuffleOptionIndices(question.options.length);
    setShuffledOrder(nextOrder);
    const correctPos = nextOrder.indexOf(question.correctIndex);
    setSelectedPos(alreadyCompleted ? correctPos : null);
    setIsCorrect(alreadyCompleted);
    setShowWrongHint(false);
  }, [question, alreadyCompleted]);

  useEffect(() => {
    if (isCorrect || showWrongHint) {
      feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [isCorrect, showWrongHint]);

  const style = EFFECT_STYLES[question.effectType];
  const correctShuffledPos = shuffledOrder.indexOf(question.correctIndex);

  const handleChoose = (pos: number) => {
    if (isCorrect) return;
    soundManager.playClickSfx();
    setSelectedPos(pos);
    const origIdx = shuffledOrder[pos];
    if (origIdx === question.correctIndex) {
      setIsCorrect(true);
      setShowWrongHint(false);
      onCorrectAnswer(question.id);
    } else {
      soundManager.playWrongSfx();
      setShowWrongHint(true);
      setShakeKey((k) => k + 1);
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quiz-modal-title"
    >
      <div
        key={shakeKey}
        className={`animate-modal-rise flex max-h-[calc(100dvh-2rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border ${style.accentBorder} bg-[#1c140f] text-stone-100 shadow-2xl ${
          showWrongHint ? 'animate-gentle-shake' : ''
        }`}
      >
        {/* Area-themed header */}
        <div
          className={`flex shrink-0 items-start justify-between gap-4 border-b border-white/10 bg-gradient-to-r ${style.headerBg} px-6 py-4`}
        >
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-stone-300">
              <span className={style.accentText}>{question.areaName}</span>
              <span aria-hidden="true">·</span>
              <span>Câu {question.order}/10</span>
              <span aria-hidden="true">·</span>
              <span>{style.motifLabel}</span>
            </div>
            <h2
              id="quiz-modal-title"
              className="font-display mt-1 text-xl font-semibold text-amber-50 sm:text-2xl"
            >
              {question.artifactTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bảng câu hỏi"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-black/25 text-stone-200 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable question body (supports drag/scroll up and down on all devices) */}
        <div className="quiz-scroll min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain touch-pan-y px-6 py-5">
          <p className="text-base leading-relaxed font-medium text-stone-100 sm:text-lg">
            {question.prompt}
          </p>

          <div className="space-y-2.5">
            {shuffledOrder.map((origIdx, pos) => {
              const opt = question.options[origIdx];
              const isPicked = selectedPos === pos;
              const isRightOpt = pos === correctShuffledPos;
              let btnStyle =
                'border-white/12 bg-white/5 text-stone-100 hover:border-amber-300/40 hover:bg-white/10';

              if (isCorrect && isRightOpt) {
                btnStyle =
                  'border-emerald-400/70 bg-emerald-950/75 text-emerald-100';
              } else if (showWrongHint && isPicked && !isRightOpt) {
                btnStyle = 'border-rose-400/70 bg-rose-950/65 text-rose-100';
              }

              return (
                <button
                  key={`${question.id}-${origIdx}`}
                  type="button"
                  disabled={isCorrect}
                  onClick={() => handleChoose(pos)}
                  className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm leading-snug transition-colors duration-150 sm:text-base focus-visible:outline-2 focus-visible:outline-amber-400 ${btnStyle}`}
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-black/30 text-xs font-semibold text-amber-200">
                    {String.fromCharCode(65 + pos)}
                  </span>
                  <span className="flex-1">{opt}</span>
                </button>
              );
            })}
          </div>

          {/* Wrong feedback with short hint */}
          {showWrongHint && !isCorrect && (
            <div
              ref={feedbackRef}
              className="flex items-start gap-2.5 rounded-xl border border-amber-400/35 bg-amber-950/45 px-4 py-3 text-sm text-amber-100"
            >
              <HelpCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
              <div>
                <p className="font-semibold text-amber-200">
                  Chưa chính xác — hãy thử lại nhé!
                </p>
                <p className="mt-0.5 text-amber-100/90">Gợi ý: {question.hint}</p>
              </div>
            </div>
          )}

          {/* Correct feedback with short explanation */}
          {isCorrect && (
            <div
              ref={feedbackRef}
              className="space-y-3 rounded-xl border border-emerald-400/40 bg-emerald-950/55 px-4 py-3.5 text-sm text-emerald-50"
            >
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span>Chính xác!</span>
                {question.id === 'door' && (
                  <span className="ml-auto flex items-center gap-1 text-xs font-medium text-amber-200">
                    <Sparkles className="h-4 w-4" />
                    Cửa Nhà Rông đã mở
                  </span>
                )}
              </div>
              <p className="leading-relaxed text-emerald-100/95">
                {question.explanation}
              </p>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClickSfx();
                    onClose();
                  }}
                  className="rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-semibold text-stone-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap"
                >
                  {question.id === 'door'
                    ? 'Bước vào khám phá Nhà Rông'
                    : isFinalStep
                    ? 'Hoàn thành hành trình'
                    : 'Tiếp tục khám phá'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
