export type GameZone = 'forest' | 'rong_interior';

export type CameraViewMode = 'overview' | 'tps' | 'fps' | 'closeup';

export type EffectType =
  | 'door'
  | 'trung'
  | 'gong'
  | 'tools'
  | 'brocade'
  | 'architecture';

export type ExhibitId =
  | 'door'
  | 'trung_1'
  | 'trung_2'
  | 'gong_1'
  | 'gong_2'
  | 'tools_1'
  | 'tools_2'
  | 'brocade_1'
  | 'brocade_2'
  | 'architecture';

export interface CulturalQuestion {
  id: ExhibitId;
  stage: 1 | 2;
  order: number;
  zone: GameZone;
  areaName: string;
  artifactTitle: string;
  subtitle: string;
  effectType: EffectType;
  prompt: string;
  options: string[];
  correctIndex: number;
  hint: string;
  explanation: string;
}

export interface DirectionInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

export interface AnalogInput {
  x: number;
  z: number;
}

export interface NearbyExhibit {
  id: ExhibitId;
  areaName: string;
  artifactTitle: string;
  effectType: EffectType;
  completed: boolean;
  locked: boolean;
}

export interface GameHudState {
  completedIds: ExhibitId[];
  currentAreaName: string;
  zone: GameZone;
  doorUnlocked: boolean;
  nearbyExhibit: NearbyExhibit | null;
  activeQuestion: CulturalQuestion | null;
  isPaused: boolean;
  isCompleted: boolean;
  audioSlotEnabled: boolean;
}

export interface ProjectedBubble {
  key: string;
  x: number;
  y: number;
  text: string;
  isFemale: boolean;
  opacity: number;
}
