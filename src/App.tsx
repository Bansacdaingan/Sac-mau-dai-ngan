import { useCallback, useEffect, useRef, useState } from 'react';
import { BookOpen, Camera, ChevronDown, DoorOpen, FileDown, Hand, Moon, Pause, Sun, Volume2, VolumeX } from 'lucide-react';
import { soundManager } from './engine/audio';
import { GuideModal } from './components/GuideModal';
import { NpcSpeechOverlay, NpcSpeechOverlayHandle } from './components/NpcSpeechOverlay';
import { PauseModal } from './components/PauseModal';
import { QuizModal } from './components/QuizModal';
import { ReportModal } from './components/ReportModal';
import { TouchDpad } from './components/TouchDpad';
import { VictoryOverlay } from './components/VictoryOverlay';
import { QUESTION_BY_ID } from './data/questions';
import { GameSceneController } from './engine/GameScene';
import {
  CameraViewMode,
  CulturalQuestion,
  DirectionInput,
  ExhibitId,
  GameZone,
  NearbyExhibit,
} from './types/game';

const CAMERA_MODE_OPTIONS: Array<{ id: CameraViewMode; label: string }> = [
  { id: 'overview', label: 'Toàn cảnh' },
  { id: 'fps', label: 'Góc nhìn thứ nhất' },
  { id: 'tps', label: 'Theo nhân vật' },
  { id: 'closeup', label: 'Cận cảnh hiện vật' },
];

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameSceneController | null>(null);
  const bubblesRef = useRef<NpcSpeechOverlayHandle | null>(null);

  const [completedIds, setCompletedIds] = useState<ExhibitId[]>([]);
  const [zone, setZone] = useState<GameZone>('forest');
  const [currentAreaName, setCurrentAreaName] = useState('Sân Nhà Rông');
  const [nearbyExhibit, setNearbyExhibit] = useState<NearbyExhibit | null>(null);
  const [activeQuestion, setActiveQuestion] = useState<CulturalQuestion | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [showReport, setShowReport] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [isNight, setIsNight] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('tps');
  const [cameraMenuOpen, setCameraMenuOpen] = useState(false);
  const cameraMenuRef = useRef<HTMLDivElement | null>(null);
  const [isMuted, setIsMuted] = useState(() => soundManager.isMuted());
  const [volume, setVolume] = useState(() => soundManager.getVolume());
  const [webglLost, setWebglLost] = useState(false);

  const doorUnlocked = completedIds.includes('door');

  // Unlock AudioContext on first user gesture, auto-resume on tab focus/visibility, and start BGM after intro
  useEffect(() => {
    const win = window as unknown as { __sacmauIntroClosed?: boolean };

    const handleUnlock = () => {
      soundManager.unlock();
      if (win.__sacmauIntroClosed) {
        soundManager.startGameAudio(false);
      }
    };

    const handleIntroClosed = () => {
      soundManager.startGameAudio(true);
    };

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        soundManager.resume();
      }
    };

    window.addEventListener('pointerdown', handleUnlock, { capture: true });
    window.addEventListener('touchstart', handleUnlock, { capture: true });
    window.addEventListener('keydown', handleUnlock, { capture: true });
    window.addEventListener('sacmau:intro-closed', handleIntroClosed);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    if (win.__sacmauIntroClosed) {
      soundManager.startGameAudio(true);
    }

    return () => {
      window.removeEventListener('pointerdown', handleUnlock, { capture: true });
      window.removeEventListener('touchstart', handleUnlock, { capture: true });
      window.removeEventListener('keydown', handleUnlock, { capture: true });
      window.removeEventListener('sacmau:intro-closed', handleIntroClosed);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      soundManager.dispose();
    };
  }, []);

  // Close 3D view dropdown when tapping outside
  useEffect(() => {
    if (!cameraMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (cameraMenuRef.current && !cameraMenuRef.current.contains(e.target as Node)) {
        setCameraMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, [cameraMenuOpen]);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = new GameSceneController(container, {
      onSnapshotChange: (snap) => {
        setZone(snap.zone);
        setCurrentAreaName(snap.currentAreaName);
        setNearbyExhibit(snap.nearbyExhibit);
      },
      onZoneChange: (nextZone) => {
        soundManager.setZone(nextZone);
      },
      onNpcBubblesUpdate: (bubbles) => {
        bubblesRef.current?.updateBubbles(bubbles);
      },
      onWebglLost: (lost) => setWebglLost(lost),
    });

    engineRef.current = controller;
    soundManager.setZone('forest');

    return () => {
      controller.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync pause & modal state to 3D engine
  useEffect(() => {
    engineRef.current?.setPaused(isPaused || showGuide || showReport);
  }, [isPaused, showGuide, showReport]);

  useEffect(() => {
    engineRef.current?.setModalOpen(activeQuestion !== null);
    engineRef.current?.setInteractingExhibit(activeQuestion?.id ?? null);
  }, [activeQuestion]);

  const toggleDayNight = () => {
    soundManager.playClickSfx();
    const next = !isNight;
    setIsNight(next);
    engineRef.current?.setDayNightMode(next);
    soundManager.setNight(next);
  };

  const handleSelectCameraMode = (mode: CameraViewMode) => {
    soundManager.playClickSfx();
    setCameraMode(mode);
    engineRef.current?.setCameraMode(mode);
    setCameraMenuOpen(false);
  };

  const toggleMute = () => {
    soundManager.unlock();
    const currentlyMuted = isMuted || volume <= 0;
    if (currentlyMuted) {
      if (volume <= 0) {
        const restored = 0.85;
        setVolume(restored);
        soundManager.setVolume(restored);
      }
      setIsMuted(false);
      soundManager.setMuted(false);
      soundManager.playClickSfx();
    } else {
      setIsMuted(true);
      soundManager.setMuted(true);
    }
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    soundManager.unlock();
    const nextVolume = Number.parseFloat(e.target.value);
    setVolume(nextVolume);
    soundManager.setVolume(nextVolume);
    if (nextVolume <= 0) {
      setIsMuted(true);
      soundManager.setMuted(true);
    } else if (isMuted) {
      setIsMuted(false);
      soundManager.setMuted(false);
    }
  };

  const openNearbyExhibit = useCallback(() => {
    if (!nearbyExhibit || isPaused || showGuide || isCompleted) return;
    soundManager.playClickSfx();
    const q = QUESTION_BY_ID[nearbyExhibit.id];
    if (q) {
      setActiveQuestion(q);
    }
  }, [nearbyExhibit, isPaused, showGuide, isCompleted]);

  const handleCloseQuestion = useCallback(() => {
    const justClosedId = activeQuestion?.id;
    setActiveQuestion(null);

    if (justClosedId === 'door' && completedIds.includes('door') && zone === 'forest') {
      engineRef.current?.stepInsideIfReady();
    }

    if (completedIds.length >= 10 && !isCompleted) {
      setIsCompleted(true);
      soundManager.playVictoryFanfare();
      engineRef.current?.triggerVictory();
    }
  }, [activeQuestion, completedIds, zone, isCompleted]);

  // Keyboard controls (WASD / Arrow keys + E/Space to interact + Escape to pause)
  useEffect(() => {
    const mapKey = (key: string): keyof DirectionInput | null => {
      switch (key.toLowerCase()) {
        case 'w':
        case 'arrowup':
          return 'up';
        case 's':
        case 'arrowdown':
          return 'down';
        case 'a':
        case 'arrowleft':
          return 'left';
        case 'd':
        case 'arrowright':
          return 'right';
        default:
          return null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const introEl = document.getElementById('intro-screen');
      if (introEl && introEl.style.display !== 'none' && introEl.style.opacity !== '0') {
        return;
      }
      const dir = mapKey(e.key);
      if (dir) {
        e.preventDefault();
        engineRef.current?.setDirectionInput({ [dir]: true });
        return;
      }
      if ((e.key === 'e' || e.key === 'E' || e.key === ' ') && !activeQuestion && !showGuide) {
        if (nearbyExhibit && !isPaused && !isCompleted) {
          e.preventDefault();
          openNearbyExhibit();
        }
      }
      if (e.key === 'Escape') {
        if (showReport) {
          setShowReport(false);
        } else if (showGuide) {
          setShowGuide(false);
        } else if (activeQuestion) {
          handleCloseQuestion();
        } else if (!isCompleted) {
          setIsPaused((p) => !p);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const dir = mapKey(e.key);
      if (dir) {
        engineRef.current?.setDirectionInput({ [dir]: false });
      }
    };

    const onBlur = () => {
      engineRef.current?.setDirectionInput({
        up: false,
        down: false,
        left: false,
        right: false,
      });
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [activeQuestion, nearbyExhibit, isPaused, showGuide, showReport, isCompleted, openNearbyExhibit, handleCloseQuestion]);

  const handleAnalogChange = useCallback((x: number, z: number) => {
    engineRef.current?.setAnalogInput(x, z);
  }, []);

  const handleCorrectAnswer = useCallback(
    (id: ExhibitId) => {
      engineRef.current?.markExhibitCompleted(id);
      if (!completedIds.includes(id)) {
        if (id === 'door') {
          soundManager.playDoorOpenChime();
        } else {
          soundManager.playSuccessChime();
        }
      }
      setCompletedIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    },
    [completedIds]
  );

  const handleRestart = useCallback(() => {
    setIsPaused(false);
    setActiveQuestion(null);
    setIsCompleted(false);
    setCompletedIds([]);
    setIsNight(false);
    soundManager.setNight(false);
    soundManager.playIntroGong();
    engineRef.current?.resetGame();
  }, []);

  const handleOpenWordReport = useCallback(() => {
    soundManager.playClickSfx();
    setShowReport(true);
  }, []);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e1612]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Nighttime Campfire NPC Speech Bubbles Overlay */}
      <NpcSpeechOverlay ref={bubblesRef} />

      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#121915] p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-amber-200/20 bg-[#1d1610] p-6">
            <h2 className="font-display text-xl font-semibold text-amber-50">
              Đang khôi phục đồ họa 3D
            </h2>
            <p className="mt-2 text-sm text-stone-300">
              Trình duyệt tạm thời giải phóng ngữ cảnh WebGL. Vui lòng đợi trong giây lát hoặc tải lại trang.
            </p>
          </div>
        </div>
      )}

      {/* Minimal HUD Layer */}
      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 sm:p-5">
        {/* Top Row: Progress + Current Area & Pause */}
        <div className="flex items-start justify-between gap-3">
          <div className="pointer-events-auto rounded-xl border border-amber-200/20 bg-[#16100c]/88 px-4 py-2.5 shadow-lg">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm">
              <span className="font-semibold text-amber-300 tabular-nums">
                Đã hoàn thành: {completedIds.length}/10
              </span>
              <span aria-hidden="true" className="text-stone-500">
                ·
              </span>
              <span className="font-medium text-stone-100">{currentAreaName}</span>
            </div>
          </div>

          <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            {/* Compact 3D Camera Mode Switcher */}
            <div ref={cameraMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  soundManager.playClickSfx();
                  setCameraMenuOpen((prev) => !prev);
                }}
                aria-expanded={cameraMenuOpen}
                aria-label="Chọn góc nhìn 3D"
                title="Chọn góc nhìn 3D"
                className="flex h-10 items-center gap-1.5 rounded-xl border border-amber-200/20 bg-[#16100c]/88 px-2.5 text-sm font-medium text-stone-100 shadow-lg transition-colors hover:bg-[#261c15] focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap sm:px-3"
              >
                <Camera className="h-4 w-4 text-amber-300" />
                <span className="hidden md:inline">Góc nhìn 3D</span>
                <ChevronDown
                  className={`h-3.5 w-3.5 text-stone-400 transition-transform ${
                    cameraMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {cameraMenuOpen && (
                <div className="absolute right-0 top-12 z-30 w-48 overflow-hidden rounded-xl border border-amber-200/25 bg-[#16100c]/95 p-1.5 shadow-2xl backdrop-blur-md">
                  {CAMERA_MODE_OPTIONS.map((opt) => {
                    const active = cameraMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleSelectCameraMode(opt.id)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors sm:text-sm ${
                          active
                            ? 'bg-amber-400/20 text-amber-200'
                            : 'text-stone-200 hover:bg-white/10'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && (
                          <span className="h-2 w-2 rounded-full bg-amber-400" />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={toggleDayNight}
              aria-label={isNight ? 'Chuyển sang chế độ Ngày' : 'Chuyển sang chế độ Đêm'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-200/20 bg-[#16100c]/88 text-amber-300 shadow-lg transition-colors hover:bg-[#261c15] focus-visible:outline-2 focus-visible:outline-amber-400"
              title={isNight ? 'Đang là Ban Đêm (Bấm để sang Ngày)' : 'Đang là Ban Ngày (Bấm để sang Đêm)'}
            >
              {isNight ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            <div className="flex h-10 items-center gap-1.5 rounded-xl border border-amber-200/20 bg-[#16100c]/88 px-2 shadow-lg sm:gap-2 sm:px-2.5">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={isMuted || volume <= 0 ? 'Bật âm thanh' : 'Tắt âm thanh'}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-amber-300 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-amber-400"
                title={isMuted || volume <= 0 ? 'Đang tắt tiếng (Bấm để bật)' : 'Đang bật tiếng (Bấm để tắt)'}
              >
                {isMuted || volume <= 0 ? (
                  <VolumeX className="h-4 w-4 text-stone-400" />
                ) : (
                  <Volume2 className="h-4 w-4" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={isMuted ? 0 : volume}
                onChange={handleVolumeChange}
                aria-label="Điều chỉnh âm lượng"
                title={`Âm lượng: ${Math.round((isMuted ? 0 : volume) * 100)}%`}
                className="h-1.5 w-14 cursor-pointer appearance-none rounded-full bg-stone-700 accent-amber-400 sm:w-20"
              />
            </div>

            <button
              type="button"
              onClick={handleOpenWordReport}
              aria-label="Mở trang tải file Word tổng hợp"
              title="Tải file Word (.docx) hoặc sao chép dán vào Word"
              className="flex h-10 items-center gap-1.5 rounded-xl border border-amber-300/35 bg-amber-400 px-3 text-sm font-semibold text-stone-950 shadow-lg transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap"
            >
              <FileDown className="h-4 w-4 shrink-0" />
              <span>Tải Word</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundManager.playClickSfx();
                setShowGuide(true);
              }}
              aria-label="Hướng dẫn chơi"
              title="Hướng dẫn chơi"
              className="flex h-10 items-center gap-2 rounded-xl border border-amber-200/20 bg-[#16100c]/88 px-3 text-sm font-medium text-stone-100 shadow-lg transition-colors hover:bg-[#261c15] focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap"
            >
              <BookOpen className="h-4 w-4 text-amber-300" />
              <span className="hidden sm:inline">Hướng dẫn</span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundManager.playClickSfx();
                setIsPaused(true);
              }}
              aria-label="Tạm dừng trò chơi"
              title="Tạm dừng trò chơi"
              className="flex h-10 items-center gap-2 rounded-xl border border-amber-200/20 bg-[#16100c]/88 px-3 text-sm font-medium text-stone-100 shadow-lg transition-colors hover:bg-[#261c15] focus-visible:outline-2 focus-visible:outline-amber-400 whitespace-nowrap sm:px-3.5"
            >
              <Pause className="h-4 w-4 text-amber-300" />
              <span className="hidden sm:inline">Tạm dừng</span>
            </button>
          </div>
        </div>

        {/* Bottom Row: 360° Joystick (left) & Contextual Interact Button (right) */}
        {!isCompleted && (
          <div className="flex items-end justify-between gap-4">
            <TouchDpad onAnalogChange={handleAnalogChange} />

            <div className="pointer-events-auto flex flex-col items-end gap-2">
              {zone === 'forest' && doorUnlocked && (
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClickSfx();
                    engineRef.current?.stepInsideIfReady();
                  }}
                  className="flex items-center gap-2 rounded-xl border border-amber-300/35 bg-[#1b140f]/92 px-4 py-2.5 text-sm font-medium text-amber-100 shadow-lg transition-colors hover:bg-[#2b2017] whitespace-nowrap"
                >
                  <DoorOpen className="h-4 w-4 text-amber-300" />
                  <span>Bước vào Nhà Rông</span>
                </button>
              )}

              {nearbyExhibit && (
                <button
                  type="button"
                  onClick={openNearbyExhibit}
                  className="flex items-center gap-2.5 rounded-2xl border border-amber-300/50 bg-amber-400 px-5 py-3.5 text-sm font-semibold text-stone-950 shadow-xl transition-transform duration-150 hover:bg-amber-300 active:scale-95 focus-visible:outline-2 focus-visible:outline-white sm:text-base whitespace-nowrap"
                >
                  <Hand className="h-5 w-5 shrink-0" />
                  <span>
                    {nearbyExhibit.completed ? 'Xem lại' : 'Tương tác'} ·{' '}
                    {nearbyExhibit.artifactTitle}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Question Modal */}
      {activeQuestion && (
        <QuizModal
          question={activeQuestion}
          alreadyCompleted={completedIds.includes(activeQuestion.id)}
          isFinalStep={completedIds.length >= 10}
          onCorrectAnswer={handleCorrectAnswer}
          onClose={handleCloseQuestion}
        />
      )}

      {/* Guide Modal */}
      {showGuide && <GuideModal onClose={() => setShowGuide(false)} />}

      {/* Word Report Modal */}
      {showReport && <ReportModal onClose={() => setShowReport(false)} />}

      {/* Pause Modal */}
      {isPaused && !isCompleted && (
        <PauseModal
          completedCount={completedIds.length}
          onResume={() => setIsPaused(false)}
          onRestart={handleRestart}
        />
      )}

      {/* Victory Overlay with 7-color fireworks */}
      {isCompleted && <VictoryOverlay onRestart={handleRestart} />}
    </div>
  );
}
