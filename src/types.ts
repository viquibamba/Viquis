export type ViquisMode = 'rapido' | 'equilibrado' | 'profundo';
export type ViquisPersona = 'asistente' | 'tutor' | 'programador' | 'creativo';
export type FolderColor = 'purple' | 'blue' | 'amber' | 'emerald' | 'rose' | 'neutral';
export type MemoryCategory = 'preferencia' | 'proyecto' | 'estilo' | 'dato';
export type ViquisPlan =
  | 'free'
  | 'pro'
  | 'plus'
  | 'lite'
  | 'ultra'
  | 'premium'
  | 'hacker'
  | 'admin';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  greetingName: string;
  photoUrl?: string;
  plan: ViquisPlan;
  mode: ViquisMode;
  persona: ViquisPersona;
  imageCount: number;
  safetyEnabled: boolean;
  webSearchEnabled: boolean;
  urlContextEnabled: boolean;
  memoryEnabled: boolean;
  adminVerified?: boolean;
}

export interface ChatFolder {
  id: string;
  ownerId: string;
  name: string;
  color: FolderColor;
  createdAtMs: number;
}

export interface ChatThread {
  id: string;
  ownerId: string;
  title: string;
  folderId?: string;
  mode: ViquisMode;
  persona: ViquisPersona;
  pinned: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AttachmentItem {
  id: string;
  name: string;
  mimeType: string;
  base64Data: string;
  previewUrl?: string;
  isImage: boolean;
}

export interface SourceCitation {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  chatId: string;
  role: 'user' | 'assistant';
  text: string;
  attachmentNames?: string[];
  attachmentPreviews?: Array<{ name: string; previewUrl: string; isImage: boolean }>;
  sources?: SourceCitation[];
  createdAtMs: number;
  streaming?: boolean;
  error?: boolean;
}

export interface MemoryItem {
  id: string;
  ownerId: string;
  content: string;
  category: MemoryCategory;
  active: boolean;
  createdAtMs: number;
}

export interface StoryboardScene {
  sceneNumber: number;
  title: string;
  durationSec: number;
  cameraMovement: string;
  transition: string;
  narration: string;
  visualDirection: string;
  musicMood: string;
  imageIndex?: number;
}

export interface StoryboardResult {
  id: string;
  title: string;
  style: string;
  totalDuration: string;
  scenes: StoryboardScene[];
  summary: string;
  createdAtMs: number;
  previewImages?: string[];
}

export type ActiveModal =
  | null
  | 'menu'
  | 'persona'
  | 'apps'
  | 'settings'
  | 'profile'
  | 'mode'
  | 'gallery'
  | 'safety'
  | 'memory'
  | 'video'
  | 'organize'
  | 'connect'
  | 'pro'
  | 'templates'
  | 'seismic';

export type AlarmSoundType = 'antirobo' | 'sismo' | 'bocina';
export type MotionSensitivity = 'alta' | 'media' | 'baja';

export interface SeismicSettings {
  soundType: AlarmSoundType;
  volume: number; // 0.2 to 1.0
  minMagnitude: number; // 2.5 | 4.0 | 5.0 | 6.0
  maxDistanceKm: number | null; // null = global
  motionEnabled: boolean;
  motionSensitivity: MotionSensitivity;
  usgsPollingEnabled: boolean;
}

export interface EarthquakeEvent {
  id: string;
  magnitude: number;
  place: string;
  timeMs: number;
  depthKm: number;
  lat: number;
  lng: number;
  url: string;
  distanceKm?: number;
}

export interface ActiveAlarmState {
  source: 'motion' | 'usgs' | 'test';
  title: string;
  detail: string;
  startedAtMs: number;
  magnitude?: number;
}

