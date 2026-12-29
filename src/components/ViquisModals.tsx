import { useRef, useState, useEffect, type ChangeEvent } from 'react';
import {
  Brain,
  Camera,
  Check,
  Clapperboard,
  Code2,
  FileText,
  Folder,
  FolderPlus,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Link2,
  LogOut,
  MessageSquare,
  Pause,
  Pin,
  Play,
  Plus,
  ShieldCheck,
  Siren,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type {
  ActiveModal,
  ChatFolder,
  ChatThread,
  EarthquakeEvent,
  FolderColor,
  MemoryCategory,
  MemoryItem,
  SeismicSettings,
  StoryboardResult,
  UserProfile,
  ViquisMode,
  ViquisPersona,
  ViquisPlan,
} from '../types';
import { GoogleGLogo, ViquisLogo, ViquisVerifiedBadge } from './ViquisLogo';
import { SeismicAlarmPanel } from './SeismicAlarmPanel';
import { PWAInstallButton } from './PWAInstallButton';
import { PlansModalContent } from './PlansModalContent';
import { formatImageLimit, getPlanImageLimit } from '../lib/plans';

export const MODE_OPTIONS: Array<{
  id: ViquisMode;
  label: string;
  desc: string;
}> = [
  { id: 'rapido', label: 'Rápido', desc: 'Respuestas ágiles para preguntas cotidianas.' },
  { id: 'equilibrado', label: 'Equilibrado', desc: 'Balance ideal entre velocidad y profundidad.' },
  { id: 'profundo', label: 'Profundo', desc: 'Mayor análisis para problemas complejos y código.' },
];

export const PERSONA_OPTIONS: Array<{
  id: ViquisPersona;
  label: string;
  desc: string;
  icon: typeof User;
}> = [
  { id: 'asistente', label: 'Asistente general', desc: 'Claro, cercano y versátil para el día a día.', icon: Sparkles },
  { id: 'tutor', label: 'Tutor personal', desc: 'Explica paso a paso con ejemplos sencillos.', icon: GraduationCap },
  { id: 'programador', label: 'Programador senior', desc: 'Código limpio, depuración y arquitectura.', icon: Code2 },
  { id: 'creativo', label: 'Director creativo', desc: 'Ideas originales, guiones y redacción.', icon: Clapperboard },
];

const FOLDER_COLORS: Array<{ id: FolderColor; label: string; dot: string }> = [
  { id: 'purple', label: 'Morado', dot: 'bg-purple-400' },
  { id: 'blue', label: 'Azul', dot: 'bg-sky-400' },
  { id: 'amber', label: 'Ámbar', dot: 'bg-amber-400' },
  { id: 'emerald', label: 'Verde', dot: 'bg-emerald-400' },
  { id: 'rose', label: 'Rosa', dot: 'bg-rose-400' },
  { id: 'neutral', label: 'Gris', dot: 'bg-zinc-400' },
];

const PROMPT_TEMPLATES = [
  { title: 'Resumir un texto', prompt: 'Resume los puntos clave y las acciones recomendadas de este texto: ' },
  { title: 'Redactar un correo', prompt: 'Ayúdame a redactar un correo profesional pero cercano sobre: ' },
  { title: 'Explicar un tema', prompt: 'Explícame de forma clara y con ejemplos cotidianos qué es: ' },
  { title: 'Revisar o crear código', prompt: 'Escríbeme código limpio y bien explicado para: ' },
  { title: 'Plan semanal', prompt: 'Organiza un plan semanal práctico y realista para lograr: ' },
];

interface ViquisModalsProps {
  activeModal: ActiveModal;
  onClose: () => void;
  onOpenModal: (modal: ActiveModal) => void;
  profile: UserProfile;
  customAvatar: string | null;
  isSignedIn: boolean;
  isAdminAccount: boolean;
  isAdminVerified: boolean;
  authEmail: string | null;
  authLoading: boolean;
  onGoogleSignIn: () => void;
  onSignOut: () => void;
  onUpdateProfile: (fields: Partial<UserProfile>) => void;
  onAdminSelectPlan: (plan: ViquisPlan) => void;
  onUploadAvatar: (dataUrl: string) => void;
  onClearAvatar: () => void;
  // Chats & Folders
  chats: ChatThread[];
  activeChatId: string | null;
  folders: ChatFolder[];
  onNewChat: () => void;
  onSelectChat: (chatId: string) => void;
  onDeleteChat: (chatId: string) => void;
  onTogglePinChat: (chatId: string, pinned: boolean) => void;
  onMoveChat: (chatId: string, folderId: string) => void;
  onCreateFolder: (name: string, color: FolderColor) => void;
  onDeleteFolder: (folderId: string) => void;
  // Memories
  memories: MemoryItem[];
  onAddMemory: (content: string, category: MemoryCategory) => void;
  onToggleMemory: (id: string, active: boolean) => void;
  onDeleteMemory: (id: string) => void;
  // Templates & Gallery
  onUseTemplate: (prompt: string) => void;
  onAttachImageFromModal: (file: File) => void;
  sessionGallery: Array<{ name: string; previewUrl: string }>;
  // Storyboards
  savedStoryboards: Array<{
    id: string;
    title: string;
    style: string;
    totalDuration: string;
    scenesCount: number;
    summary: string;
  }>;
  onSaveStoryboard: (sb: StoryboardResult) => void;
  // Seismic Alert & Anti-Theft Alarm
  seismicArmed: boolean;
  seismicSettings: SeismicSettings;
  seismicMotionLevel: number;
  seismicMotionStatus: string | null;
  earthquakes: EarthquakeEvent[];
  quakesLoading: boolean;
  quakesError: string | null;
  quakesLastCheckedAtMs: number | null;
  userLocation: { lat: number; lng: number } | null;
  locationLoading: boolean;
  onToggleSeismicArmed: () => void;
  onUpdateSeismicSettings: (patch: Partial<SeismicSettings>) => void;
  onTriggerSeismicTest: (kind: 'test' | 'simulated_quake') => void;
  onRefreshQuakes: () => void;
  onRequestLocation: () => void;
  onClearLocation: () => void;
}

export function ViquisModals(props: ViquisModalsProps) {
  const { activeModal, onClose, profile } = props;
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const [nameDraft, setNameDraft] = useState(profile.greetingName);
  const [memInput, setMemInput] = useState('');
  const [memCategory, setMemCategory] = useState<MemoryCategory>('preferencia');
  const [folderInput, setFolderInput] = useState('');
  const [folderColor, setFolderColor] = useState<FolderColor>('purple');
  const [filterFolderId, setFilterFolderId] = useState<string>('all');
  const [chatSearch, setChatSearch] = useState('');

  // Storyboard studio state
  const [videoTitle, setVideoTitle] = useState('Mi historia visual');
  const [videoStyle, setVideoStyle] = useState('Cinematográfico');
  const [videoDuration, setVideoDuration] = useState('30 segundos');
  const [videoNotes, setVideoNotes] = useState('');
  const [videoImages, setVideoImages] = useState<
    Array<{ name: string; mimeType: string; base64Data: string; previewUrl: string }>
  >([]);
  const [storyboardLoading, setStoryboardLoading] = useState(false);
  const [storyboardError, setStoryboardError] = useState('');
  const [currentStoryboard, setCurrentStoryboard] = useState<StoryboardResult | null>(null);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);

  useEffect(() => {
    setNameDraft(profile.greetingName);
  }, [profile.greetingName, activeModal]);

  useEffect(() => {
    if (!isPlayingPreview || !currentStoryboard || currentStoryboard.scenes.length === 0) return;
    const timer = window.setInterval(() => {
      setActiveSceneIdx((prev) => (prev + 1) % currentStoryboard.scenes.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isPlayingPreview, currentStoryboard]);

  if (!activeModal) return null;

  const displayAvatar = props.customAvatar || profile.photoUrl || null;

  const handleAvatarFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        props.onUploadAvatar(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleVideoFiles = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 6);
    files.forEach((file) => {
      if (!file.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64Data = dataUrl.split(',')[1] || '';
        setVideoImages((prev) => [
          ...prev.slice(0, 5),
          { name: file.name, mimeType: file.type, base64Data, previewUrl: dataUrl },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleGenerateStoryboard = async () => {
    setStoryboardLoading(true);
    setStoryboardError('');
    setIsPlayingPreview(false);
    setActiveSceneIdx(0);
    try {
      const res = await fetch('/api/storyboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: videoTitle,
          style: videoStyle,
          duration: videoDuration,
          notes: videoNotes,
          images: videoImages.map((img) => ({
            name: img.name,
            mimeType: img.mimeType,
            base64Data: img.base64Data,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Error al generar el guión.');
      }
      const sb: StoryboardResult = {
        id: `stb_${Date.now()}`,
        title: data.title || videoTitle,
        style: videoStyle,
        totalDuration: data.totalDuration || videoDuration,
        summary: data.summary || '',
        scenes: Array.isArray(data.scenes) ? data.scenes : [],
        createdAtMs: Date.now(),
        previewImages: videoImages.map((v) => v.previewUrl),
      };
      setCurrentStoryboard(sb);
      props.onSaveStoryboard(sb);
    } catch (err) {
      setStoryboardError(err instanceof Error ? err.message : 'No se pudo generar el guión.');
    } finally {
      setStoryboardLoading(false);
    }
  };

  const filteredChats = props.chats.filter((chat) => {
    const matchesSearch =
      !chatSearch.trim() || chat.title.toLowerCase().includes(chatSearch.trim().toLowerCase());
    const matchesFolder =
      filterFolderId === 'all' ||
      (filterFolderId === 'none' ? !chat.folderId : chat.folderId === filterFolderId);
    return matchesSearch && matchesFolder;
  });

  const modalTitleMap: Record<Exclude<ActiveModal, null>, string> = {
    menu: 'Conversaciones',
    persona: 'Modo de asistente',
    apps: 'Herramientas de Viquis',
    settings: 'Configuración',
    profile: 'Tu perfil',
    mode: 'Nivel de pensamiento',
    gallery: 'Galería e imágenes',
    safety: 'Lineamientos de seguridad',
    memory: 'Memoria IA',
    video: 'Galería a video',
    organize: 'Organizar',
    connect: 'Conectar aplicaciones',
    pro: 'Planes y suscripciones',
    templates: 'Plantillas rápidas',
    seismic: 'Alerta de sismos',
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm animate-viquis-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={modalTitleMap[activeModal]}
        className="w-full sm:max-w-[520px] max-h-[86dvh] bg-[#111113] border border-[#28282D] rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden shadow-2xl"
      >
        {/* Drag handle mobile */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#3A3A40]" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#222226] shrink-0">
          <h2 className="text-base font-bold text-white tracking-tight">
            {modalTitleMap[activeModal]}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full bg-[#1C1C20] border border-[#2E2E34] flex items-center justify-center text-[#A1A1AA] hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto viquis-scroll p-5 space-y-4">
          {/* --- MENU / CONVERSACIONES --- */}
          {activeModal === 'menu' && (
            <>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    props.onNewChat();
                    onClose();
                  }}
                  className="flex-1 h-11 rounded-full bg-white text-black text-sm font-semibold flex items-center justify-center gap-2 hover:bg-[#E5E5EA] transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Nueva conversación
                </button>
                <button
                  type="button"
                  onClick={() => props.onOpenModal('organize')}
                  className="h-11 px-4 rounded-full bg-[#1B1B1F] border border-[#2E2E34] text-sm text-[#D1D1D6] hover:text-white flex items-center gap-2"
                >
                  <Folder className="w-4 h-4 text-[#A78BFA]" />
                  Carpetas
                </button>
              </div>
              <input
                type="text"
                value={chatSearch}
                onChange={(e) => setChatSearch(e.target.value)}
                placeholder="Buscar conversaciones..."
                className="w-full h-10 rounded-full bg-[#1A1A1E] border border-[#2C2C32] px-4 text-sm text-white placeholder-[#7A7A82] focus:outline-none focus:border-[#52525B]"
              />
              {filteredChats.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#8E8E93]">
                  Aún no hay conversaciones guardadas.
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredChats.map((chat) => {
                    const folder = props.folders.find((f) => f.id === chat.folderId);
                    const isActive = chat.id === props.activeChatId;
                    return (
                      <div
                        key={chat.id}
                        className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition-colors ${
                          isActive
                            ? 'bg-[#1F1F24] border-[#44444C]'
                            : 'bg-[#161619] border-[#25252A] hover:border-[#3A3A42]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            props.onSelectChat(chat.id);
                            onClose();
                          }}
                          className="flex-1 min-w-0 text-left flex items-center gap-2.5"
                        >
                          <MessageSquare className="w-4 h-4 text-[#8E8E93] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-white truncate">
                              {chat.title}
                            </div>
                            <div className="text-xs text-[#8E8E93] flex items-center gap-1.5">
                              <span>{folder ? folder.name : 'Sin carpeta'}</span>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{chat.mode}</span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onTogglePinChat(chat.id, !chat.pinned)}
                          aria-label={chat.pinned ? 'Quitar fijado' : 'Fijar'}
                          className={`p-2 rounded-full transition-colors ${
                            chat.pinned ? 'text-amber-400 bg-amber-500/10' : 'text-[#8E8E93] hover:text-white'
                          }`}
                        >
                          <Pin className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => props.onDeleteChat(chat.id)}
                          aria-label="Eliminar conversación"
                          className="p-2 rounded-full text-[#8E8E93] hover:text-rose-400 transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {/* --- PERSONA --- */}
          {activeModal === 'persona' && (
            <div className="space-y-2.5">
              {PERSONA_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = profile.persona === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      props.onUpdateProfile({ persona: opt.id });
                      onClose();
                    }}
                    className={`w-full flex items-center gap-3.5 rounded-2xl border p-4 text-left transition-colors ${
                      selected
                        ? 'bg-[#1E1E24] border-[#8B5CF6]'
                        : 'bg-[#161619] border-[#26262B] hover:border-[#3A3A42]'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-full bg-[#222228] flex items-center justify-center text-[#A78BFA] shrink-0">
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold text-white">{opt.label}</div>
                      <div className="text-xs text-[#8E8E93] mt-0.5">{opt.desc}</div>
                    </div>
                    {selected && <Check className="w-5 h-5 text-[#A78BFA] shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* --- MODE --- */}
          {activeModal === 'mode' && (
            <div className="space-y-2.5">
              {MODE_OPTIONS.map((opt) => {
                const selected = profile.mode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      props.onUpdateProfile({ mode: opt.id });
                      onClose();
                    }}
                    className={`w-full flex items-center justify-between rounded-2xl border p-4 text-left transition-colors ${
                      selected
                        ? 'bg-[#1E1E24] border-white/60'
                        : 'bg-[#161619] border-[#26262B] hover:border-[#3A3A42]'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-white flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${
                            selected ? 'bg-white' : 'bg-[#52525B]'
                          }`}
                        />
                        {opt.label}
                      </div>
                      <p className="text-xs text-[#8E8E93] mt-1">{opt.desc}</p>
                    </div>
                    {selected && <Check className="w-5 h-5 text-white shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}

          {/* --- APPS GRID --- */}
          {activeModal === 'apps' && (
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'memory' as ActiveModal, title: 'Memoria IA', desc: 'Recuerdos persistentes', icon: Brain, color: 'text-[#A78BFA]' },
                { id: 'video' as ActiveModal, title: 'Galería a video', desc: 'Guión desde tus fotos', icon: Clapperboard, color: 'text-[#A78BFA]' },
                { id: 'organize' as ActiveModal, title: 'Organizar', desc: 'Carpetas y chats', icon: Folder, color: 'text-[#A78BFA]' },
                { id: 'connect' as ActiveModal, title: 'Conectar', desc: 'Búsqueda web y URLs', icon: Link2, color: 'text-sky-400' },
                { id: 'gallery' as ActiveModal, title: 'Imágenes', desc: `${profile.imageCount.toLocaleString('es-CO')} / ${formatImageLimit(getPlanImageLimit(profile.plan))} img`, icon: ImageIcon, color: 'text-emerald-400' },
                { id: 'templates' as ActiveModal, title: 'Plantillas', desc: 'Atajos de escritura', icon: FileText, color: 'text-amber-400' },
                { id: 'seismic' as ActiveModal, title: 'Alerta de sismos', desc: props.seismicArmed ? 'Vigilancia activa' : 'Alarma anti-robo', icon: Siren, color: 'text-rose-400' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => props.onOpenModal(item.id)}
                    className="rounded-2xl bg-[#161619] border border-[#26262B] hover:border-[#3F3F48] p-4 text-left transition-colors"
                  >
                    <Icon className={`w-5 h-5 mb-2.5 ${item.color}`} />
                    <div className="text-sm font-semibold text-white">{item.title}</div>
                    <div className="text-xs text-[#8E8E93] mt-0.5 tabular-nums">{item.desc}</div>
                  </button>
                );
              })}
            </div>
          )}

          {/* --- PROFILE --- */}
          {activeModal === 'profile' && (
            <div className="space-y-5">
              <div className="flex flex-col items-center gap-3 py-2">
                <div className="relative">
                  <div className="w-24 h-24 rounded-full bg-[#1C1C20] border border-[#323238] overflow-hidden flex items-center justify-center">
                    {displayAvatar ? (
                      <img
                        src={displayAvatar}
                        alt={profile.greetingName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-11 h-11 text-[#C7C7CC]" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    aria-label="Cambiar foto de perfil"
                    className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#2563EB] border-2 border-[#111113] flex items-center justify-center text-white hover:bg-[#1D4ED8] transition-colors"
                  >
                    <Camera className="w-4 h-4" />
                  </button>
                  <input
                    ref={avatarInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleAvatarFile}
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    className="text-xs font-medium text-[#93C5FD] hover:text-white"
                  >
                    Subir foto
                  </button>
                  {props.customAvatar && (
                    <>
                      <span className="text-[#52525B]">·</span>
                      <button
                        type="button"
                        onClick={props.onClearAvatar}
                        className="text-xs font-medium text-[#8E8E93] hover:text-rose-400"
                      >
                        Restablecer
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Nombre en el saludo (&ldquo;Hola, {nameDraft || 'Viquis'}&rdquo;)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="flex-1 h-11 rounded-full bg-[#1A1A1E] border border-[#2E2E34] px-4 text-sm text-white focus:outline-none focus:border-[#6366F1]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const clean = nameDraft.trim() || 'Viquis';
                      props.onUpdateProfile({ greetingName: clean });
                      onClose();
                    }}
                    className="h-11 px-5 rounded-full bg-white text-black text-sm font-semibold hover:bg-[#E5E5EA] transition-colors"
                  >
                    Guardar
                  </button>
                </div>
              </div>

              <div className="pt-3 border-t border-[#222226]">
                {props.isSignedIn ? (
                  <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#161619] border border-[#26262B] p-3.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-semibold text-white truncate">
                          {profile.displayName}
                        </span>
                        {props.isAdminVerified && (
                          <ViquisVerifiedBadge size={16} className="shrink-0" />
                        )}
                      </div>
                      <div className="text-xs text-[#8E8E93] truncate">
                        {props.authEmail || 'Cuenta de Google conectada'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        props.onSignOut();
                        onClose();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#241616] border border-[#5B2626] px-3.5 py-2 text-xs font-medium text-rose-300 hover:bg-[#321D1D] shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      Salir
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={props.onGoogleSignIn}
                    disabled={props.authLoading}
                    className="w-full h-12 rounded-full bg-[#1C1C1F] border border-[#323238] flex items-center justify-center gap-2.5 text-sm font-medium text-white hover:bg-[#252529] transition-colors disabled:opacity-60"
                  >
                    <GoogleGLogo size={18} />
                    <span>{props.authLoading ? 'Conectando...' : 'Continuar con Google'}</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* --- SETTINGS --- */}
          {activeModal === 'settings' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[#A1A1AA]">
                  Nombre del saludo
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    maxLength={40}
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="flex-1 h-10 rounded-full bg-[#1A1A1E] border border-[#2E2E34] px-4 text-sm text-white focus:outline-none focus:border-white/40"
                  />
                  <button
                    type="button"
                    onClick={() => props.onUpdateProfile({ greetingName: nameDraft.trim() || 'Viquis' })}
                    className="h-10 px-4 rounded-full bg-white text-black text-xs font-semibold hover:bg-[#E5E5EA]"
                  >
                    Guardar
                  </button>
                </div>
              </div>

              {[
                {
                  label: 'Lineamientos de seguridad',
                  desc: 'Respuestas respetuosas, seguras y responsables.',
                  checked: profile.safetyEnabled,
                  onToggle: () => props.onUpdateProfile({ safetyEnabled: !profile.safetyEnabled }),
                },
                {
                  label: 'Usar Memoria IA',
                  desc: 'Aplica tus recuerdos activos en cada conversación.',
                  checked: profile.memoryEnabled,
                  onToggle: () => props.onUpdateProfile({ memoryEnabled: !profile.memoryEnabled }),
                },
                {
                  label: 'Búsqueda web en vivo',
                  desc: 'Consulta fuentes actualizadas en Google Search.',
                  checked: profile.webSearchEnabled,
                  onToggle: () => props.onUpdateProfile({ webSearchEnabled: !profile.webSearchEnabled }),
                },
                {
                  label: 'Lectura de enlaces (URL)',
                  desc: 'Analiza páginas web cuando pegues una URL.',
                  checked: profile.urlContextEnabled,
                  onToggle: () => props.onUpdateProfile({ urlContextEnabled: !profile.urlContextEnabled }),
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex items-center justify-between gap-4 rounded-2xl bg-[#161619] border border-[#26262B] px-4 py-3.5"
                >
                  <div>
                    <div className="text-sm font-medium text-white">{row.label}</div>
                    <div className="text-xs text-[#8E8E93] mt-0.5">{row.desc}</div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={row.checked}
                    onClick={row.onToggle}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                      row.checked ? 'bg-[#8B5CF6]' : 'bg-[#323238]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                        row.checked ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              ))}

              <PWAInstallButton />

              <div className="rounded-2xl bg-[#161619] border border-[#26262B] p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Siren
                      className={`w-5 h-5 shrink-0 mt-0.5 ${
                        props.seismicArmed ? 'text-red-400 animate-pulse' : 'text-rose-400'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">
                        Alerta de sismos y anti-robo
                      </div>
                      <div className="text-xs text-[#8E8E93] mt-0.5">
                        {props.seismicArmed
                          ? 'Activa hasta M11.0 · tono de sismo distinto al anti-robo.'
                          : 'Tonos separados para sismos (hasta M11.0) y anti-robo.'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={props.seismicArmed}
                    aria-label="Activar o desactivar alerta de sismos"
                    onClick={props.onToggleSeismicArmed}
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                      props.seismicArmed ? 'bg-red-500' : 'bg-[#323238]'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                        props.seismicArmed ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { id: 'antirobo', label: 'Anti-robo' },
                    { id: 'sismo', label: 'Sismo' },
                    { id: 'bocina', label: 'Bocina' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => props.onUpdateSeismicSettings({ soundType: opt.id })}
                      className={`h-8 rounded-lg border text-xs font-medium transition-colors ${
                        props.seismicSettings.soundType === opt.id
                          ? 'bg-[#261607] border-[#724417] text-[#F5B06B]'
                          : 'bg-[#111114] border-[#26262C] text-[#A1A1AA]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-[#8E8E93] tabular-nums">
                    <span>Volumen de alarma</span>
                    <span>{Math.round(props.seismicSettings.volume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={1}
                    step={0.05}
                    value={props.seismicSettings.volume}
                    onChange={(e) =>
                      props.onUpdateSeismicSettings({ volume: Number(e.target.value) })
                    }
                    aria-label="Volumen de alarma anti-robo"
                    className="w-full accent-[#F59220]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => props.onTriggerSeismicTest('test')}
                    className="h-9 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold transition-colors"
                  >
                    Probar anti-robo
                  </button>
                  <button
                    type="button"
                    onClick={() => props.onTriggerSeismicTest('simulated_quake')}
                    className="h-9 rounded-xl bg-[#24160A] border border-[#724417] hover:bg-[#331E0D] text-[#F5B06B] text-xs font-semibold transition-colors"
                  >
                    Simular sismo
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => props.onOpenModal('seismic')}
                  className="w-full h-9 rounded-xl bg-[#1E1E23] border border-[#32323A] hover:bg-[#27272E] text-white text-xs font-medium transition-colors"
                >
                  Sismos en vivo y rango hasta M11.0
                </button>
              </div>

              <div className="flex items-center justify-between rounded-2xl bg-[#161619] border border-[#26262B] px-4 py-3">
                <div className="text-sm text-[#D1D1D6] tabular-nums">
                  Uso de imágenes: {profile.imageCount.toLocaleString('es-CO')} / {formatImageLimit(getPlanImageLimit(profile.plan))} img
                </div>
                <button
                  type="button"
                  onClick={() => props.onUpdateProfile({ imageCount: 0 })}
                  className="text-xs font-medium text-[#A1A1AA] hover:text-white"
                >
                  Reiniciar
                </button>
              </div>
            </div>
          )}

          {/* --- SAFETY --- */}
          {activeModal === 'safety' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#261708] border border-[#7C4A15]/60 p-4 flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-[#F59E0B] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-semibold text-[#F5B263]">
                    Lineamientos de seguridad {profile.safetyEnabled ? 'activos' : 'pausados'}
                  </div>
                  <p className="text-xs text-[#D6A56E] mt-1 leading-relaxed">
                    Viquis prioriza respuestas seguras, claras y respetuosas, evitando contenido dañino,
                    peligroso o engañoso en todas tus conversaciones.
                  </p>
                </div>
              </div>
              <ul className="space-y-2.5 text-sm text-[#C7C7CC]">
                <li className="rounded-xl bg-[#161619] border border-[#26262B] p-3">
                  Protección de privacidad: tus recuerdos y chats se guardan exclusivamente bajo tu cuenta.
                </li>
                <li className="rounded-xl bg-[#161619] border border-[#26262B] p-3">
                  Verificación responsable: activa Búsqueda web en vivo para respaldar datos actuales con enlaces.
                </li>
              </ul>
              <button
                type="button"
                onClick={() => props.onUpdateProfile({ safetyEnabled: !profile.safetyEnabled })}
                className="w-full h-11 rounded-full bg-[#1C1C20] border border-[#323238] text-sm font-medium text-white hover:bg-[#25252B] transition-colors"
              >
                {profile.safetyEnabled ? 'Mantener activos' : 'Activar lineamientos'}
              </button>
            </div>
          )}

          {/* --- GALLERY --- */}
          {activeModal === 'gallery' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#161619] border border-[#26262B] p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#8E8E93]">Imágenes analizadas</div>
                  <div className="text-2xl font-bold text-white tabular-nums mt-0.5">
                    {profile.imageCount.toLocaleString('es-CO')} <span className="text-base font-normal text-[#8E8E93]">/ {formatImageLimit(getPlanImageLimit(profile.plan))} img</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-full bg-white text-black px-4 py-2.5 text-xs font-semibold hover:bg-[#E5E5EA] transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Subir imagen
                </button>
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      props.onAttachImageFromModal(file);
                      onClose();
                    }
                    e.target.value = '';
                  }}
                />
              </div>

              {props.sessionGallery.length === 0 ? (
                <div className="py-10 text-center text-sm text-[#8E8E93]">
                  Sube una foto desde el botón <strong className="text-white">+</strong> o aquí arriba para que Viquis la analice.
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2.5">
                  {props.sessionGallery.map((img, i) => (
                    <div key={i} className="relative aspect-square rounded-2xl overflow-hidden border border-[#2C2C32]">
                      <img src={img.previewUrl} alt={img.name} className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* --- MEMORIA IA --- */}
          {activeModal === 'memory' && (
            <div className="space-y-4">
              <p className="text-xs text-[#8E8E93] leading-relaxed">
                Guarda tus preferencias, proyectos o estilo. Viquis usará los recuerdos activos automáticamente en tus respuestas.
              </p>
              <div className="space-y-2.5">
                <textarea
                  rows={2}
                  maxLength={500}
                  value={memInput}
                  onChange={(e) => setMemInput(e.target.value)}
                  placeholder="Ej.: Prefiero respuestas breves con listas claras..."
                  className="w-full rounded-2xl bg-[#1A1A1E] border border-[#2E2E34] px-4 py-3 text-sm text-white placeholder-[#7A7A82] focus:outline-none focus:border-[#8B5CF6] resize-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                    {(['preferencia', 'proyecto', 'estilo', 'dato'] as MemoryCategory[]).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setMemCategory(cat)}
                        className={`px-3 py-1.5 rounded-full text-xs capitalize transition-colors shrink-0 ${
                          memCategory === cat
                            ? 'bg-[#8B5CF6] text-white'
                            : 'bg-[#1A1A1E] border border-[#2C2C32] text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!memInput.trim()) return;
                      props.onAddMemory(memInput.trim(), memCategory);
                      setMemInput('');
                    }}
                    className="h-9 px-4 rounded-full bg-white text-black text-xs font-semibold hover:bg-[#E5E5EA] shrink-0"
                  >
                    Guardar
                  </button>
                </div>
              </div>

              {props.memories.length === 0 ? (
                <div className="py-8 text-center text-sm text-[#8E8E93]">
                  No tienes recuerdos guardados todavía.
                </div>
              ) : (
                <div className="space-y-2">
                  {props.memories.map((mem) => (
                    <div
                      key={mem.id}
                      className="flex items-start gap-3 rounded-2xl bg-[#161619] border border-[#26262B] p-3.5"
                    >
                      <button
                        type="button"
                        onClick={() => props.onToggleMemory(mem.id, !mem.active)}
                        aria-label="Activar o desactivar recuerdo"
                        className={`mt-0.5 w-5 h-5 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                          mem.active
                            ? 'bg-[#8B5CF6] border-[#8B5CF6] text-white'
                            : 'border-[#52525B]'
                        }`}
                      >
                        {mem.active && <Check className="w-3 h-3" />}
                      </button>
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm leading-snug ${mem.active ? 'text-white' : 'text-[#7A7A82] line-through'}`}>
                          {mem.content}
                        </p>
                        <span className="text-[11px] text-[#8E8E93] capitalize mt-1 block">
                          {mem.category}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => props.onDeleteMemory(mem.id)}
                        aria-label="Eliminar recuerdo"
                        className="p-1.5 text-[#8E8E93] hover:text-rose-400"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* --- GALERÍA A VIDEO --- */}
          {activeModal === 'video' && (
            <div className="space-y-4">
              <p className="text-xs text-[#8E8E93] leading-relaxed">
                Sube hasta 6 fotos de tu galería y Viquis diseñará un guión escena por escena con vista previa animada listo para editar o grabar.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={videoTitle}
                  onChange={(e) => setVideoTitle(e.target.value)}
                  placeholder="Título del video"
                  className="h-10 rounded-full bg-[#1A1A1E] border border-[#2E2E34] px-4 text-sm text-white focus:outline-none focus:border-[#8B5CF6]"
                />
                <select
                  value={videoStyle}
                  onChange={(e) => setVideoStyle(e.target.value)}
                  className="h-10 rounded-full bg-[#1A1A1E] border border-[#2E2E34] px-4 text-sm text-white focus:outline-none"
                >
                  <option value="Cinematográfico">Cinematográfico</option>
                  <option value="Dinámico Reel / TikTok">Dinámico Reel / TikTok</option>
                  <option value="Documental cálido">Documental cálido</option>
                  <option value="Minimalista editorial">Minimalista editorial</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(e.target.value)}
                  className="h-10 rounded-full bg-[#1A1A1E] border border-[#2E2E34] px-4 text-xs text-white focus:outline-none"
                >
                  <option value="15 segundos">15 segundos</option>
                  <option value="30 segundos">30 segundos</option>
                  <option value="60 segundos">60 segundos</option>
                </select>
                <button
                  type="button"
                  onClick={() => videoInputRef.current?.click()}
                  className="flex-1 h-10 rounded-full bg-[#1A1A1E] border border-[#323238] text-xs font-medium text-white hover:bg-[#25252B] flex items-center justify-center gap-2"
                >
                  <Upload className="w-3.5 h-3.5 text-[#A78BFA]" />
                  Agregar fotos ({videoImages.length}/6)
                </button>
                <input
                  ref={videoInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleVideoFiles}
                />
              </div>

              {videoImages.length > 0 && (
                <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                  {videoImages.map((img, i) => (
                    <div key={i} className="relative w-16 h-16 rounded-xl overflow-hidden border border-[#2E2E34] shrink-0">
                      <img src={img.previewUrl} alt={img.name} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setVideoImages((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center"
                        aria-label="Quitar foto"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <textarea
                rows={2}
                value={videoNotes}
                onChange={(e) => setVideoNotes(e.target.value)}
                placeholder="Describe el ritmo, mensaje o emoción que quieres transmitir..."
                className="w-full rounded-2xl bg-[#1A1A1E] border border-[#2E2E34] px-4 py-2.5 text-sm text-white placeholder-[#7A7A82] focus:outline-none focus:border-[#8B5CF6] resize-none"
              />

              <button
                type="button"
                onClick={handleGenerateStoryboard}
                disabled={storyboardLoading}
                className="w-full h-11 rounded-full bg-[#8B5CF6] text-white text-sm font-semibold hover:bg-[#7C3AED] transition-colors disabled:opacity-60"
              >
                {storyboardLoading ? 'Creando guión visual...' : 'Generar guión de video'}
              </button>

              {storyboardError && (
                <div className="rounded-xl bg-[#2A1414] border border-[#6E2C2C] p-3 text-xs text-[#FCA5A5]">
                  {storyboardError}
                </div>
              )}

              {currentStoryboard && currentStoryboard.scenes.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-[#26262B]">
                  <div className="rounded-2xl overflow-hidden bg-black border border-[#2C2C32]">
                    {(() => {
                      const scene = currentStoryboard.scenes[activeSceneIdx] || currentStoryboard.scenes[0];
                      const previewImg =
                        currentStoryboard.previewImages &&
                        currentStoryboard.previewImages.length > 0
                          ? currentStoryboard.previewImages[activeSceneIdx % currentStoryboard.previewImages.length]
                          : null;
                      return (
                        <div className="relative aspect-video bg-gradient-to-br from-[#191624] via-[#0c0c0f] to-[#121620] flex flex-col justify-end p-4">
                          {previewImg && (
                            <img
                              src={previewImg}
                              alt={scene.title}
                              className="absolute inset-0 w-full h-full object-cover opacity-70 transition-transform duration-1000"
                            />
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent" />
                          <div className="relative z-10">
                            <div className="text-[11px] text-[#C4B5FD] tabular-nums">
                              Escena {scene.sceneNumber} · {scene.durationSec}s · {scene.cameraMovement}
                            </div>
                            <div className="text-sm font-bold text-white mt-0.5">{scene.title}</div>
                            <p className="text-xs text-[#E5E5EA] mt-1 line-clamp-2">{scene.narration}</p>
                          </div>
                        </div>
                      );
                    })()}
                    <div className="flex items-center justify-between px-3.5 py-2.5 bg-[#161619]">
                      <button
                        type="button"
                        onClick={() => setIsPlayingPreview((p) => !p)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-white hover:text-[#C4B5FD]"
                      >
                        {isPlayingPreview ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                        {isPlayingPreview ? 'Pausar vista previa' : 'Reproducir secuencia'}
                      </button>
                      <span className="text-xs text-[#8E8E93] tabular-nums">
                        {activeSceneIdx + 1} / {currentStoryboard.scenes.length}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {currentStoryboard.scenes.map((sc, idx) => (
                      <button
                        key={sc.sceneNumber}
                        type="button"
                        onClick={() => setActiveSceneIdx(idx)}
                        className={`w-full text-left rounded-xl border p-3 transition-colors ${
                          idx === activeSceneIdx
                            ? 'bg-[#1D1B27] border-[#8B5CF6]'
                            : 'bg-[#161619] border-[#26262B]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-white">
                            {sc.sceneNumber}. {sc.title}
                          </span>
                          <span className="text-[#8E8E93] tabular-nums">{sc.durationSec}s</span>
                        </div>
                        <p className="text-xs text-[#A1A1AA] mt-1">{sc.visualDirection}</p>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {props.savedStoryboards.length > 0 && !currentStoryboard && (
                <div className="space-y-2 pt-2 border-t border-[#222226]">
                  <div className="text-xs font-medium text-[#8E8E93]">Guiones guardados</div>
                  {props.savedStoryboards.map((item) => (
                    <div key={item.id} className="rounded-xl bg-[#161619] border border-[#26262B] p-3">
                      <div className="text-sm font-medium text-white">{item.title}</div>
                      <div className="text-xs text-[#8E8E93] mt-0.5">
                        {item.style} · {item.totalDuration} · {item.scenesCount} escenas
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* --- ORGANIZAR --- */}
          {activeModal === 'organize' && (
            <div className="space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  maxLength={60}
                  value={folderInput}
                  onChange={(e) => setFolderInput(e.target.value)}
                  placeholder="Nombre de nueva carpeta..."
                  className="flex-1 h-10 rounded-full bg-[#1A1A1E] border border-[#2E2E34] px-4 text-sm text-white placeholder-[#7A7A82] focus:outline-none focus:border-[#8B5CF6]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!folderInput.trim()) return;
                    props.onCreateFolder(folderInput.trim(), folderColor);
                    setFolderInput('');
                  }}
                  className="h-10 px-4 rounded-full bg-white text-black text-xs font-semibold flex items-center gap-1.5 hover:bg-[#E5E5EA] shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                  Crear
                </button>
              </div>
              <div className="flex items-center gap-2">
                {FOLDER_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    aria-label={c.label}
                    onClick={() => setFolderColor(c.id)}
                    className={`w-6 h-6 rounded-full ${c.dot} transition-transform ${
                      folderColor === c.id ? 'ring-2 ring-white scale-110' : 'opacity-65 hover:opacity-100'
                    }`}
                  />
                ))}
              </div>

              <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                <button
                  type="button"
                  onClick={() => setFilterFolderId('all')}
                  className={`px-3 py-1.5 rounded-full text-xs shrink-0 ${
                    filterFolderId === 'all' ? 'bg-white text-black font-semibold' : 'bg-[#1A1A1E] text-[#A1A1AA]'
                  }`}
                >
                  Todos
                </button>
                <button
                  type="button"
                  onClick={() => setFilterFolderId('none')}
                  className={`px-3 py-1.5 rounded-full text-xs shrink-0 ${
                    filterFolderId === 'none' ? 'bg-white text-black font-semibold' : 'bg-[#1A1A1E] text-[#A1A1AA]'
                  }`}
                >
                  Sin carpeta
                </button>
                {props.folders.map((fld) => {
                  const colorObj = FOLDER_COLORS.find((c) => c.id === fld.color);
                  return (
                    <div key={fld.id} className="flex items-center gap-1 bg-[#1A1A1E] border border-[#2C2C32] rounded-full pl-3 pr-1.5 py-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setFilterFolderId(fld.id)}
                        className={`flex items-center gap-1.5 text-xs ${
                          filterFolderId === fld.id ? 'text-white font-semibold' : 'text-[#A1A1AA]'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${colorObj?.dot || 'bg-purple-400'}`} />
                        {fld.name}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (filterFolderId === fld.id) setFilterFolderId('all');
                          props.onDeleteFolder(fld.id);
                        }}
                        aria-label={`Eliminar carpeta ${fld.name}`}
                        className="p-0.5 text-[#7A7A82] hover:text-rose-400"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="space-y-2 pt-2 border-t border-[#222226]">
                {filteredChats.length === 0 ? (
                  <p className="text-sm text-[#8E8E93] text-center py-6">
                    No hay conversaciones en esta vista.
                  </p>
                ) : (
                  filteredChats.map((chat) => (
                    <div key={chat.id} className="rounded-2xl bg-[#161619] border border-[#26262B] p-3 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          props.onSelectChat(chat.id);
                          onClose();
                        }}
                        className="flex-1 min-w-0 text-left text-sm text-white truncate hover:text-[#C4B5FD]"
                      >
                        {chat.title}
                      </button>
                      <select
                        value={chat.folderId || ''}
                        onChange={(e) => props.onMoveChat(chat.id, e.target.value)}
                        className="h-8 rounded-full bg-[#222228] border border-[#32323A] px-2.5 text-xs text-[#D1D1D6] max-w-[130px]"
                      >
                        <option value="">Sin carpeta</option>
                        {props.folders.map((fld) => (
                          <option key={fld.id} value={fld.id}>
                            {fld.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* --- CONECTAR --- */}
          {activeModal === 'connect' && (
            <div className="space-y-3">
              <p className="text-xs text-[#8E8E93] leading-relaxed">
                Activa las herramientas integradas que Viquis puede usar directamente al responder tus preguntas.
              </p>
              {[
                {
                  title: 'Búsqueda web en vivo',
                  desc: 'Encuentra información actualizada con citas verificables.',
                  icon: Globe,
                  enabled: profile.webSearchEnabled,
                  toggle: () => props.onUpdateProfile({ webSearchEnabled: !profile.webSearchEnabled }),
                },
                {
                  title: 'Contexto de enlaces (URL)',
                  desc: 'Lee y resume páginas web cuando pegas una dirección.',
                  icon: Link2,
                  enabled: profile.urlContextEnabled,
                  toggle: () => props.onUpdateProfile({ urlContextEnabled: !profile.urlContextEnabled }),
                },
                {
                  title: 'Memoria persistente',
                  desc: 'Conecta tus recuerdos y preferencias guardadas.',
                  icon: Brain,
                  enabled: profile.memoryEnabled,
                  toggle: () => props.onUpdateProfile({ memoryEnabled: !profile.memoryEnabled }),
                },
              ].map((tool) => {
                const Icon = tool.icon;
                return (
                  <div
                    key={tool.title}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[#161619] border border-[#26262B] p-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-full bg-[#202026] flex items-center justify-center text-[#A78BFA] shrink-0">
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white">{tool.title}</div>
                        <div className="text-xs text-[#8E8E93] mt-0.5">{tool.desc}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={tool.enabled}
                      onClick={tool.toggle}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                        tool.enabled ? 'bg-[#8B5CF6]' : 'bg-[#323238]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                          tool.enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* --- PLANES Y SUSCRIPCIONES --- */}
          {activeModal === 'pro' && (
            <PlansModalContent
              profile={profile}
              isAdminAccount={props.isAdminAccount}
              onAdminSelectPlan={props.onAdminSelectPlan}
            />
          )}

          {/* --- PLANTILLAS --- */}
          {activeModal === 'templates' && (
            <div className="space-y-2.5">
              {PROMPT_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.title}
                  type="button"
                  onClick={() => {
                    props.onUseTemplate(tpl.prompt);
                    onClose();
                  }}
                  className="w-full text-left rounded-2xl bg-[#161619] border border-[#26262B] hover:border-[#44444C] p-3.5 transition-colors"
                >
                  <div className="text-sm font-semibold text-white">{tpl.title}</div>
                  <div className="text-xs text-[#8E8E93] mt-0.5 line-clamp-1">{tpl.prompt}</div>
                </button>
              ))}
            </div>
          )}
          {/* --- ALERTA DE SISMOS / ANTI-ROBO --- */}
          {activeModal === 'seismic' && (
            <SeismicAlarmPanel
              armed={props.seismicArmed}
              settings={props.seismicSettings}
              motionLevel={props.seismicMotionLevel}
              motionStatus={props.seismicMotionStatus}
              earthquakes={props.earthquakes}
              quakesLoading={props.quakesLoading}
              quakesError={props.quakesError}
              lastCheckedAtMs={props.quakesLastCheckedAtMs}
              userLocation={props.userLocation}
              locationLoading={props.locationLoading}
              onToggleArmed={props.onToggleSeismicArmed}
              onUpdateSettings={props.onUpdateSeismicSettings}
              onTriggerTest={props.onTriggerSeismicTest}
              onRefreshQuakes={props.onRefreshQuakes}
              onRequestLocation={props.onRequestLocation}
              onClearLocation={props.onClearLocation}
            />
          )}
        </div>
      </div>
    </div>
  );
}
