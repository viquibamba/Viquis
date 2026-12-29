import { useCallback, useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ArrowUp,
  AudioLines,
  Bot,
  Brain,
  Camera,
  Clapperboard,
  FileText,
  Folder,
  Image as ImageIcon,
  LayoutGrid,
  Menu,
  Pencil,
  Plus,
  Settings,
  Siren,
  SlidersHorizontal,
  Square,
  User,
  X,
} from 'lucide-react';
import {
  auth,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  createChatThread,
  createFolder,
  createMemory,
  fetchChatMessages,
  fetchChats,
  fetchFolders,
  fetchMemories,
  fetchStoryboards,
  loadOrCreateUserProfile,
  moveChatToFolder,
  removeChatThread,
  removeFolder,
  removeMemory,
  renameChatThread,
  saveChatMessage,
  saveStoryboardRecord,
  toggleMemoryActive,
  togglePinChat,
  updateAdminPlan,
  updateAdminVerified,
  updateUserProfileFields,
} from './lib/firestoreStore';
import type {
  ActiveAlarmState,
  ActiveModal,
  AttachmentItem,
  ChatFolder,
  ChatMessage,
  ChatThread,
  EarthquakeEvent,
  FolderColor,
  MemoryCategory,
  MemoryItem,
  SeismicSettings,
  SourceCitation,
  StoryboardResult,
  UserProfile,
  ViquisMode,
  ViquisPlan,
} from './types';
import { GoogleGLogo, ViquisLogo, ViquisVerifiedBadge } from './components/ViquisLogo';
import { ChatFeed } from './components/ChatFeed';
import { MODE_OPTIONS, ViquisModals } from './components/ViquisModals';
import { EmergencyAlarmOverlay } from './components/SeismicAlarmPanel';
import { ErrorBoundary } from './components/ErrorBoundary';
import { formatImageLimit, getPlanImageLimit } from './lib/plans';
import {
  SENSITIVITY_THRESHOLDS,
  alarmSiren,
  fetchRecentEarthquakes,
} from './lib/seismicAlarm';

const DEFAULT_PROFILE: UserProfile = {
  ownerId: 'guest',
  displayName: 'Viquis',
  greetingName: 'Viquis',
  photoUrl: '',
  plan: 'free',
  mode: 'equilibrado',
  persona: 'asistente',
  imageCount: 0,
  safetyEnabled: true,
  webSearchEnabled: false,
  urlContextEnabled: false,
  memoryEnabled: true,
  adminVerified: false,
};

const DEFAULT_SEISMIC_SETTINGS: SeismicSettings = {
  soundType: 'antirobo',
  volume: 0.9,
  minMagnitude: 4.0,
  maxDistanceKm: null,
  motionEnabled: true,
  motionSensitivity: 'media',
  usgsPollingEnabled: true,
};

const STORAGE_KEY_PREFIX = 'viquis_state_v1_';

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveLocal(key: string, value: unknown): void {
  try {
    localStorage.setItem(STORAGE_KEY_PREFIX + key, JSON.stringify(value));
  } catch {
    // quota or unavailable
  }
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function ViquisWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [verifiedToast, setVerifiedToast] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(() => {
    const loaded = loadLocal<UserProfile>('profile', DEFAULT_PROFILE);
    return {
      ...loaded,
      plan: 'free',
      adminVerified: false,
    };
  });
  const [customAvatar, setCustomAvatar] = useState<string | null>(() =>
    loadLocal<string | null>('avatar_guest', null),
  );

  const [folders, setFolders] = useState<ChatFolder[]>(() =>
    loadLocal<ChatFolder[]>('folders', []),
  );
  const [chats, setChats] = useState<ChatThread[]>(() =>
    loadLocal<ChatThread[]>('chats', []),
  );
  const [memories, setMemories] = useState<MemoryItem[]>(() =>
    loadLocal<MemoryItem[]>('memories', []),
  );
  const [savedStoryboards, setSavedStoryboards] = useState<
    Array<{
      id: string;
      title: string;
      style: string;
      totalDuration: string;
      scenesCount: number;
      summary: string;
    }>
  >(() => loadLocal('storyboards', []));

  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [attachments, setAttachments] = useState<AttachmentItem[]>([]);
  const [sessionGallery, setSessionGallery] = useState<Array<{ name: string; previewUrl: string }>>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [editingGreeting, setEditingGreeting] = useState(false);
  const [greetingDraft, setGreetingDraft] = useState(profile.greetingName);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

  // Seismic alert & anti-theft alarm state
  const [seismicSettings, setSeismicSettings] = useState<SeismicSettings>(() => ({
    ...DEFAULT_SEISMIC_SETTINGS,
    ...loadLocal<Partial<SeismicSettings>>('seismic_settings', {}),
  }));
  const [seismicArmed, setSeismicArmed] = useState(false);
  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarmState | null>(null);
  const [seismicMotionLevel, setSeismicMotionLevel] = useState(0);
  const [seismicMotionStatus, setSeismicMotionStatus] = useState<string | null>(null);
  const [earthquakes, setEarthquakes] = useState<EarthquakeEvent[]>([]);
  const [quakesLoading, setQuakesLoading] = useState(false);
  const [quakesError, setQuakesError] = useState<string | null>(null);
  const [quakesLastCheckedAtMs, setQuakesLastCheckedAtMs] = useState<number | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const feedEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const seenQuakeIdsRef = useRef<Set<string>>(new Set());
  const quakesInitializedRef = useRef(false);
  const motionCooldownUntilRef = useRef(0);
  const sustainedHitsRef = useRef(0);
  const prevAccelRef = useRef<{ x: number; y: number; z: number } | null>(null);

  // Sync guest localStorage when unauthenticated
  useEffect(() => {
    if (!uid) {
      saveLocal('profile', profile);
    }
  }, [profile, uid]);

  useEffect(() => {
    if (!uid) saveLocal('folders', folders);
  }, [folders, uid]);

  useEffect(() => {
    if (!uid) saveLocal('chats', chats);
  }, [chats, uid]);

  useEffect(() => {
    if (!uid) saveLocal('memories', memories);
  }, [memories, uid]);

  useEffect(() => {
    if (!uid) saveLocal('storyboards', savedStoryboards);
  }, [savedStoryboards, uid]);

  // Firestore startup check + Auth listener
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setUid(user.uid);
        setAuthEmail(user.email || null);
        setCustomAvatar(loadLocal<string | null>(`avatar_${user.uid}`, null));
        try {
          const [loadedProfile, loadedFolders, loadedChats, loadedMemories, loadedStoryboards] =
            await Promise.all([
              loadOrCreateUserProfile(user.uid, user.displayName || 'Viquis', user.photoURL),
              fetchFolders(user.uid),
              fetchChats(user.uid),
              fetchMemories(user.uid),
              fetchStoryboards(user.uid),
            ]);
          setProfile(loadedProfile);
          setGreetingDraft(loadedProfile.greetingName);
          setFolders(loadedFolders);
          setChats(loadedChats);
          setMemories(loadedMemories);
          setSavedStoryboards(loadedStoryboards);
        } catch (err) {
          console.error('Error loading user workspace:', err);
          setAuthError('No se pudieron sincronizar tus datos en este momento.');
        }
      } else {
        setUid(null);
        setAuthEmail(null);
        setCustomAvatar(loadLocal<string | null>('avatar_guest', null));
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Scroll to bottom smoothly when new messages arrive
  useEffect(() => {
    if (messages.length > 0) {
      feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages]);

  // Persist seismic preferences and ensure siren stops on unmount
  useEffect(() => {
    saveLocal('seismic_settings', seismicSettings);
    if (activeAlarm) {
      alarmSiren.setVolume(seismicSettings.volume);
    }
  }, [seismicSettings, activeAlarm]);

  useEffect(() => {
    return () => {
      alarmSiren.stop();
    };
  }, []);

  const triggerAlarm = useCallback(
    (alarm: ActiveAlarmState) => {
      setActiveAlarm(alarm);
      const effectiveSound =
        alarm.source === 'usgs'
          ? 'sismo'
          : seismicSettings.soundType === 'bocina'
            ? 'bocina'
            : 'antirobo';
      alarmSiren.start(effectiveSound, seismicSettings.volume);
    },
    [seismicSettings.soundType, seismicSettings.volume],
  );

  const stopAlarm = useCallback(() => {
    alarmSiren.stop();
    setActiveAlarm(null);
    sustainedHitsRef.current = 0;
    motionCooldownUntilRef.current = Date.now() + 2500;
  }, []);

  const refreshEarthquakes = useCallback(
    async (checkForNewAlerts = false) => {
      setQuakesLoading(true);
      setQuakesError(null);
      try {
        const list = await fetchRecentEarthquakes(userLocation);
        setEarthquakes(list);
        setQuakesLastCheckedAtMs(Date.now());

        if (!quakesInitializedRef.current) {
          list.forEach((q) => seenQuakeIdsRef.current.add(q.id));
          quakesInitializedRef.current = true;
          return;
        }

        if (checkForNewAlerts && seismicArmed && seismicSettings.usgsPollingEnabled) {
          const freshAlert = list.find((q) => {
            if (seenQuakeIdsRef.current.has(q.id)) return false;
            if (q.magnitude < seismicSettings.minMagnitude) return false;
            if (
              seismicSettings.maxDistanceKm !== null &&
              typeof q.distanceKm === 'number' &&
              q.distanceKm > seismicSettings.maxDistanceKm
            ) {
              return false;
            }
            return Date.now() - q.timeMs < 1000 * 60 * 30;
          });

          list.forEach((q) => seenQuakeIdsRef.current.add(q.id));

          if (freshAlert) {
            triggerAlarm({
              source: 'usgs',
              title: '¡SISMO DETECTADO!',
              magnitude: freshAlert.magnitude,
              detail: `${freshAlert.place}${
                typeof freshAlert.distanceKm === 'number'
                  ? ` · a ${freshAlert.distanceKm} km`
                  : ''
              }`,
              startedAtMs: Date.now(),
            });
          }
        } else {
          list.forEach((q) => seenQuakeIdsRef.current.add(q.id));
        }
      } catch (err) {
        setQuakesError(
          err instanceof Error ? err.message : 'Error al consultar datos sísmicos.',
        );
      } finally {
        setQuakesLoading(false);
      }
    },
    [
      seismicArmed,
      seismicSettings.maxDistanceKm,
      seismicSettings.minMagnitude,
      seismicSettings.usgsPollingEnabled,
      triggerAlarm,
      userLocation,
    ],
  );

  // Fetch USGS data when opening modal
  useEffect(() => {
    if (activeModal === 'seismic') {
      void refreshEarthquakes(false);
    }
  }, [activeModal, refreshEarthquakes]);

  // Poll USGS every 45s while armed
  useEffect(() => {
    if (!seismicArmed || !seismicSettings.usgsPollingEnabled) return;
    void refreshEarthquakes(true);
    const id = window.setInterval(() => {
      void refreshEarthquakes(true);
    }, 45_000);
    return () => window.clearInterval(id);
  }, [seismicArmed, seismicSettings.usgsPollingEnabled, refreshEarthquakes]);

  // Accelerometer / DeviceMotion listener for local tremor & anti-theft detection
  useEffect(() => {
    if (!seismicSettings.motionEnabled && !seismicArmed) {
      setSeismicMotionLevel(0);
      return;
    }
    if (typeof window === 'undefined' || !('DeviceMotionEvent' in window)) {
      setSeismicMotionStatus('Este dispositivo no tiene sensor de movimiento disponible.');
      return;
    }

    const threshold = SENSITIVITY_THRESHOLDS[seismicSettings.motionSensitivity];
    const shouldListen = activeModal === 'seismic' || seismicArmed;
    if (!shouldListen) return;

    const handleMotion = (event: DeviceMotionEvent) => {
      const acc = event.acceleration ?? event.accelerationIncludingGravity;
      if (!acc) return;
      const x = acc.x ?? 0;
      const y = acc.y ?? 0;
      const z = acc.z ?? 0;

      let delta = 0;
      if (event.acceleration && event.acceleration.x !== null) {
        delta = Math.sqrt(x * x + y * y + z * z);
      } else if (prevAccelRef.current) {
        const dx = x - prevAccelRef.current.x;
        const dy = y - prevAccelRef.current.y;
        const dz = z - prevAccelRef.current.z;
        delta = Math.sqrt(dx * dx + dy * dy + dz * dz);
      }
      prevAccelRef.current = { x, y, z };

      setSeismicMotionLevel((prev) => Number(Math.max(delta, prev * 0.72).toFixed(2)));

      if (
        seismicArmed &&
        seismicSettings.motionEnabled &&
        !activeAlarm &&
        Date.now() > motionCooldownUntilRef.current
      ) {
        if (delta >= threshold) {
          sustainedHitsRef.current += 1;
          if (sustainedHitsRef.current >= 2) {
            sustainedHitsRef.current = 0;
            triggerAlarm({
              source: 'motion',
              title: '¡SACUDIDA DETECTADA!',
              detail: `El sensor detectó un movimiento fuerte de ${delta.toFixed(1)} m/s². Revisa si es un sismo o movimiento del dispositivo.`,
              startedAtMs: Date.now(),
            });
          }
        } else {
          sustainedHitsRef.current = Math.max(0, sustainedHitsRef.current - 1);
        }
      }
    };

    window.addEventListener('devicemotion', handleMotion);
    setSeismicMotionStatus(
      seismicArmed
        ? 'Sensor listo. Deja el teléfono en una superficie firme.'
        : 'Mide en vivo al mover el teléfono. Activa la vigilancia para que suene.',
    );

    return () => {
      window.removeEventListener('devicemotion', handleMotion);
    };
  }, [
    activeAlarm,
    activeModal,
    seismicArmed,
    seismicSettings.motionEnabled,
    seismicSettings.motionSensitivity,
    triggerAlarm,
  ]);

  const handleToggleSeismicArmed = async () => {
    alarmSiren.unlock();
    if (seismicArmed) {
      setSeismicArmed(false);
      stopAlarm();
      return;
    }

    // Request iOS 13+ DeviceMotion permission safely inside user gesture
    const MotionCtor = window.DeviceMotionEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (
      seismicSettings.motionEnabled &&
      MotionCtor &&
      typeof MotionCtor.requestPermission === 'function'
    ) {
      try {
        const perm = await MotionCtor.requestPermission();
        if (perm !== 'granted') {
          setSeismicMotionStatus('Permiso de sensor denegado. Solo funcionarán las alertas USGS.');
        }
      } catch {
        setSeismicMotionStatus('No se pudo solicitar permiso del sensor.');
      }
    }

    motionCooldownUntilRef.current = Date.now() + 2500;
    sustainedHitsRef.current = 0;
    prevAccelRef.current = null;
    setSeismicArmed(true);
    void refreshEarthquakes(false);
  };

  const handleUpdateSeismicSettings = (patch: Partial<SeismicSettings>) => {
    setSeismicSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleTriggerSeismicTest = (kind: 'test' | 'simulated_quake') => {
    alarmSiren.unlock();
    if (kind === 'simulated_quake') {
      const simMag = seismicSettings.minMagnitude >= 6 ? seismicSettings.minMagnitude : 6.4;
      triggerAlarm({
        source: 'usgs',
        title: simMag >= 9 ? '¡SISMO EXTREMO SIMULADO!' : '¡SISMO SIMULADO!',
        magnitude: simMag,
        detail:
          'Prueba de alerta sísmica con tono de sismo distinto al anti-robo. Si fuera real, busca zona segura.',
        startedAtMs: Date.now(),
      });
    } else {
      triggerAlarm({
        source: 'test',
        title: '¡ALARMA ANTI-ROBO!',
        detail: 'Sirena anti-robo de prueba activa (solo suena, sin vibración).',
        startedAtMs: Date.now(),
      });
    }
  };

  const handleRequestLocation = () => {
    if (!navigator.geolocation) {
      setQuakesError('Tu navegador no permite obtener la ubicación.');
      return;
    }
    setLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationLoading(false);
      },
      () => {
        setQuakesError('No se pudo acceder a tu ubicación.');
        setLocationLoading(false);
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  };

  const handleClearLocation = () => {
    setUserLocation(null);
    setSeismicSettings((prev) => ({ ...prev, maxDistanceKm: null }));
  };

  const isAdminAccount =
    Boolean(uid) &&
    authEmail?.toLowerCase() === 'viquibamba@gmail.com' &&
    Boolean(auth.currentUser?.emailVerified);

  const isAdminVerified =
    isAdminAccount && Boolean(profile.adminVerified);

  const handleAdminSelectPlan = useCallback(
    async (nextPlan: ViquisPlan) => {
      if (!uid || !isAdminAccount) return;
      const previousPlan = profile.plan;
      setProfile((prev) => ({ ...prev, plan: nextPlan }));
      try {
        await updateAdminPlan(uid, nextPlan);
        setVerifiedToast(`Plan ${nextPlan.toUpperCase()} activado`);
        window.setTimeout(() => setVerifiedToast(null), 2600);
      } catch (err) {
        console.error('Error updating admin plan:', err);
        setProfile((prev) => ({ ...prev, plan: previousPlan }));
        setAuthError('No se pudo actualizar el plan de administrador.');
      }
    },
    [uid, isAdminAccount, profile.plan],
  );

  const handleUpdateProfile = useCallback(
    async (fields: Partial<UserProfile>) => {
      const safeFields = { ...fields };
      delete safeFields.adminVerified;
      delete safeFields.plan;
      setProfile((prev) => ({ ...prev, ...safeFields }));
      if (safeFields.greetingName !== undefined) {
        setGreetingDraft(safeFields.greetingName);
      }
      if (uid) {
        try {
          await updateUserProfileFields(uid, safeFields);
        } catch (err) {
          console.error('Error updating profile:', err);
        }
      }
    },
    [uid],
  );

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('No se pudo iniciar sesión con Google. Intenta de nuevo.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setActiveChatId(null);
      setMessages([]);
      setProfile({
        ...loadLocal<UserProfile>('profile', DEFAULT_PROFILE),
        plan: 'free',
        adminVerified: false,
      });
      setFolders(loadLocal<ChatFolder[]>('folders', []));
      setChats(loadLocal<ChatThread[]>('chats', []));
      setMemories(loadLocal<MemoryItem[]>('memories', []));
      setSavedStoryboards(loadLocal('storyboards', []));
    } catch (err) {
      console.error('Sign out error:', err);
    }
  };

  const handleUploadAvatar = (dataUrl: string) => {
    setCustomAvatar(dataUrl);
    saveLocal(`avatar_${uid || 'guest'}`, dataUrl);
  };

  const handleClearAvatar = () => {
    setCustomAvatar(null);
    saveLocal(`avatar_${uid || 'guest'}`, null);
  };

  const handleNewChat = () => {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setIsStreaming(false);
    setActiveChatId(null);
    setMessages([]);
    setAttachments([]);
    setInputValue('');
  };

  const handleSelectChat = async (chatId: string) => {
    setActiveChatId(chatId);
    if (uid) {
      try {
        const loaded = await fetchChatMessages(uid, chatId);
        setMessages(loaded);
      } catch (err) {
        console.error('Error loading messages:', err);
      }
    } else {
      setMessages(loadLocal<ChatMessage[]>(`msgs_${chatId}`, []));
    }
  };

  const handleDeleteChat = async (chatId: string) => {
    setChats((prev) => prev.filter((c) => c.id !== chatId));
    if (activeChatId === chatId) {
      handleNewChat();
    }
    if (uid) {
      try {
        await removeChatThread(uid, chatId);
      } catch (err) {
        console.error('Error deleting chat:', err);
      }
    }
  };

  const handleTogglePinChat = async (chatId: string, pinned: boolean) => {
    setChats((prev) =>
      prev
        .map((c) => (c.id === chatId ? { ...c, pinned } : c))
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAtMs - a.updatedAtMs),
    );
    if (uid) {
      try {
        await togglePinChat(uid, chatId, pinned);
      } catch (err) {
        console.error('Error pinning chat:', err);
      }
    }
  };

  const handleMoveChat = async (chatId: string, folderId: string) => {
    setChats((prev) =>
      prev.map((c) => (c.id === chatId ? { ...c, folderId: folderId || undefined } : c)),
    );
    if (uid) {
      try {
        await moveChatToFolder(uid, chatId, folderId);
      } catch (err) {
        console.error('Error moving chat:', err);
      }
    }
  };

  const handleCreateFolder = async (name: string, color: FolderColor) => {
    if (uid) {
      try {
        const fld = await createFolder(uid, name, color);
        setFolders((prev) => [...prev, fld]);
      } catch (err) {
        console.error('Error creating folder:', err);
      }
    } else {
      const fld: ChatFolder = {
        id: `fld_${Date.now()}`,
        ownerId: 'guest',
        name,
        color,
        createdAtMs: Date.now(),
      };
      setFolders((prev) => [...prev, fld]);
    }
  };

  const handleDeleteFolder = async (folderId: string) => {
    setFolders((prev) => prev.filter((f) => f.id !== folderId));
    setChats((prev) => prev.map((c) => (c.folderId === folderId ? { ...c, folderId: undefined } : c)));
    if (uid) {
      try {
        await removeFolder(uid, folderId);
      } catch (err) {
        console.error('Error deleting folder:', err);
      }
    }
  };

  const handleAddMemory = async (content: string, category: MemoryCategory) => {
    if (uid) {
      try {
        const mem = await createMemory(uid, content, category);
        setMemories((prev) => [mem, ...prev]);
      } catch (err) {
        console.error('Error creating memory:', err);
      }
    } else {
      const mem: MemoryItem = {
        id: `mem_${Date.now()}`,
        ownerId: 'guest',
        content,
        category,
        active: true,
        createdAtMs: Date.now(),
      };
      setMemories((prev) => [mem, ...prev]);
    }
  };

  const handleToggleMemory = async (id: string, active: boolean) => {
    setMemories((prev) => prev.map((m) => (m.id === id ? { ...m, active } : m)));
    if (uid) {
      try {
        await toggleMemoryActive(uid, id, active);
      } catch (err) {
        console.error('Error toggling memory:', err);
      }
    }
  };

  const handleDeleteMemory = async (id: string) => {
    setMemories((prev) => prev.filter((m) => m.id !== id));
    if (uid) {
      try {
        await removeMemory(uid, id);
      } catch (err) {
        console.error('Error deleting memory:', err);
      }
    }
  };

  const handleSaveStoryboard = async (sb: StoryboardResult) => {
    const entry = {
      id: sb.id,
      title: sb.title,
      style: sb.style,
      totalDuration: sb.totalDuration,
      scenesCount: sb.scenes.length,
      summary: sb.summary,
    };
    setSavedStoryboards((prev) => [entry, ...prev.slice(0, 19)]);
    if (uid) {
      try {
        await saveStoryboardRecord(uid, sb);
      } catch (err) {
        console.error('Error saving storyboard:', err);
      }
    }
  };

  const processAttachedFiles = (files: File[]) => {
    files.slice(0, 6).forEach((file) => {
      const isImage = file.type.startsWith('image/');
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64Data = dataUrl.split(',')[1] || '';
        if (!base64Data) return;
        const item: AttachmentItem = {
          id: `att_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          base64Data,
          previewUrl: isImage ? dataUrl : undefined,
          isImage,
        };
        setAttachments((prev) => [...prev.slice(0, 5), item]);
        if (isImage) {
          setSessionGallery((prev) => [{ name: file.name, previewUrl: dataUrl }, ...prev.slice(0, 29)]);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleFileInput = (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) processAttachedFiles(files);
    e.target.value = '';
  };

  const handleToggleVoice = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setAuthError('Tu navegador no admite dictado por voz. Escribe tu pregunta directamente.');
      window.setTimeout(() => setAuthError(null), 3500);
      return;
    }

    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = 'es-ES';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onresult = (event) => {
      const transcripts: string[] = [];
      for (let i = 0; i < event.results.length; i++) {
        transcripts.push(event.results[i][0].transcript);
      }
      setInputValue(transcripts.join(' '));
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  const handleSend = async (overridePrompt?: string) => {
    const promptText = (overridePrompt ?? inputValue).trim();
    const currentAttachments = overridePrompt ? [] : attachments;
    if ((!promptText && currentAttachments.length === 0) || isStreaming) return;

    if (
      !overridePrompt &&
      currentAttachments.length === 0 &&
      promptText === 'π' &&
      auth.currentUser?.emailVerified &&
      auth.currentUser?.email?.toLowerCase() === 'viquibamba@gmail.com'
    ) {
      setInputValue('');
      setProfile((prev) => ({ ...prev, adminVerified: true }));
      if (uid) {
        try {
          await updateAdminVerified(uid, true);
          setVerifiedToast('Verificación de administrador activada');
        } catch (err) {
          console.error('Error activating admin verification:', err);
          setProfile((prev) => ({ ...prev, adminVerified: false }));
          setAuthError('No se pudo activar la verificación en este momento.');
        }
      }
      window.setTimeout(() => setVerifiedToast(null), 3000);
      return;
    }

    const imageAttachmentsCount = currentAttachments.filter((a) => a.isImage).length;
    if (imageAttachmentsCount > 0) {
      const planLimit = getPlanImageLimit(profile.plan);
      const nextCount =
        planLimit === null
          ? Math.min(3000000, profile.imageCount + imageAttachmentsCount)
          : Math.min(planLimit, profile.imageCount + imageAttachmentsCount);
      handleUpdateProfile({ imageCount: nextCount });
    }

    // Ensure chat thread exists
    let chatId = activeChatId;
    const threadTitle = (promptText || currentAttachments[0]?.name || 'Nueva conversación').slice(0, 80);

    if (!chatId) {
      if (uid) {
        try {
          const created = await createChatThread(uid, threadTitle, profile.mode, profile.persona);
          chatId = created.id;
          setChats((prev) => [created, ...prev]);
        } catch (err) {
          console.error('Error creating chat thread:', err);
          chatId = `local_${Date.now()}`;
        }
      } else {
        const localChat: ChatThread = {
          id: `cht_${Date.now()}`,
          ownerId: 'guest',
          title: threadTitle,
          mode: profile.mode,
          persona: profile.persona,
          pinned: false,
          createdAtMs: Date.now(),
          updatedAtMs: Date.now(),
        };
        chatId = localChat.id;
        setChats((prev) => [localChat, ...prev]);
      }
      setActiveChatId(chatId);
    }

    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      chatId,
      role: 'user',
      text: promptText,
      attachmentNames: currentAttachments.map((a) => a.name),
      attachmentPreviews: currentAttachments
        .filter((a) => a.previewUrl || !a.isImage)
        .map((a) => ({
          name: a.name,
          previewUrl: a.previewUrl || '',
          isImage: a.isImage,
        })),
      createdAtMs: Date.now(),
    };

    const assistantMsgId = `ast_${Date.now() + 1}`;
    const assistantPlaceholder: ChatMessage = {
      id: assistantMsgId,
      chatId,
      role: 'assistant',
      text: '',
      createdAtMs: Date.now() + 1,
      streaming: true,
    };

    const priorHistory = messages.filter((m) => !m.error && m.text.trim().length > 0);
    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);
    setInputValue('');
    setAttachments([]);
    setIsStreaming(true);

    if (uid && !chatId.startsWith('local_')) {
      saveChatMessage(uid, chatId, 'user', promptText, userMsg.attachmentNames).catch((err) =>
        console.error('Error saving user message:', err),
      );
      if (priorHistory.length === 0) {
        renameChatThread(uid, chatId, threadTitle).catch(() => {});
      }
    }

    const activeMemories = profile.memoryEnabled
      ? memories.filter((m) => m.active).map((m) => m.content)
      : [];

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';
    let sources: SourceCitation[] = [];
    let errored = false;

    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: promptText,
          messages: priorHistory.map((m) => ({ role: m.role, text: m.text })),
          mode: profile.mode,
          persona: profile.persona,
          greetingName: profile.greetingName,
          memories: activeMemories,
          safetyEnabled: profile.safetyEnabled,
          webSearchEnabled: profile.webSearchEnabled,
          urlContextEnabled: profile.urlContextEnabled,
          attachments: currentAttachments.map((a) => ({
            name: a.name,
            mimeType: a.mimeType,
            base64Data: a.base64Data,
          })),
        }),
      });

      if (!response.ok || !response.body) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || 'No se pudo conectar con Viquis.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const rawEvent of events) {
          const line = rawEvent.trim();
          if (!line.startsWith('data:')) continue;
          const payloadStr = line.slice(5).trim();
          if (!payloadStr) continue;
          try {
            const payload = JSON.parse(payloadStr);
            if (payload.type === 'delta' && payload.text) {
              accumulated += payload.text;
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantMsgId ? { ...m, text: accumulated } : m,
                ),
              );
            } else if (payload.type === 'sources' && Array.isArray(payload.sources)) {
              sources = payload.sources;
              setMessages((prev) =>
                prev.map((m) => (m.id === assistantMsgId ? { ...m, sources } : m)),
              );
            } else if (payload.type === 'error') {
              errored = true;
              accumulated = payload.message || 'Ocurrió un error al responder.';
            }
          } catch {
            // ignore partial SSE chunk
          }
        }
      }
    } catch (err) {
      if ((err as Error).name !== 'AbortError') {
        errored = true;
        accumulated =
          err instanceof Error
            ? err.message
            : 'No se pudo completar la respuesta de Viquis.';
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === assistantMsgId
            ? { ...m, text: accumulated || 'Sin respuesta.', streaming: false, error: errored, sources }
            : m,
        );
        if (!uid && chatId) {
          saveLocal(`msgs_${chatId}`, updated.map((x) => ({ ...x, attachmentPreviews: undefined })));
        }
        return updated;
      });

      if (uid && chatId && !chatId.startsWith('local_') && !errored && accumulated) {
        saveChatMessage(uid, chatId, 'assistant', accumulated).catch((err) =>
          console.error('Error saving assistant message:', err),
        );
      }
    }
  };

  const handleStopStreaming = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleSaveGreetingInline = () => {
    const clean = greetingDraft.trim() || 'Viquis';
    handleUpdateProfile({ greetingName: clean });
    setEditingGreeting(false);
  };

  const currentModeLabel =
    MODE_OPTIONS.find((m) => m.id === profile.mode)?.label || 'Equilibrado';
  const displayAvatar = customAvatar || profile.photoUrl || null;
  const hasDraftOrAttachment = inputValue.trim().length > 0 || attachments.length > 0;
  const showHero = messages.length === 0;

  return (
    <div className="h-[100dvh] w-full bg-black text-white flex flex-col items-center overflow-hidden select-none">
      {/* Unified frame keeping exact screenshot proportions on mobile and desktop */}
      <div
        className={`h-full w-full flex flex-col overflow-hidden ${
          showHero ? 'max-w-[440px]' : 'max-w-[780px]'
        }`}
      >
        {/* Top Bar — Exact 5 circular dark icon buttons matching the reference image */}
        <header className="w-full flex items-center justify-between px-4 pt-3.5 pb-1 shrink-0 z-20">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveModal('menu')}
              aria-label="Abrir conversaciones"
              className="w-[46px] h-[46px] rounded-full bg-[#111113] border border-[#343438] flex items-center justify-center text-[#E5E5EA] hover:bg-[#1C1C20] hover:border-[#4A4A52] transition-colors"
            >
              <Menu className="w-[20px] h-[20px]" strokeWidth={1.7} />
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('persona')}
              aria-label="Elegir modo de asistente"
              className="w-[46px] h-[46px] rounded-full bg-[#111113] border border-[#343438] flex items-center justify-center text-[#E5E5EA] hover:bg-[#1C1C20] hover:border-[#4A4A52] transition-colors"
            >
              <Bot className="w-[22px] h-[22px]" strokeWidth={1.65} />
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setActiveModal('apps')}
              aria-label="Herramientas de Viquis"
              className="w-[46px] h-[46px] rounded-full bg-[#111113] border border-[#343438] flex items-center justify-center text-[#E5E5EA] hover:bg-[#1C1C20] hover:border-[#4A4A52] transition-colors"
            >
              <LayoutGrid className="w-[19px] h-[19px]" strokeWidth={1.6} />
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('settings')}
              aria-label="Configuración"
              className="w-[46px] h-[46px] rounded-full bg-[#111113] border border-[#343438] flex items-center justify-center text-[#E5E5EA] hover:bg-[#1C1C20] hover:border-[#4A4A52] transition-colors"
            >
              <Settings className="w-[20px] h-[20px]" strokeWidth={1.6} />
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('profile')}
              aria-label="Perfil y foto"
              className="relative w-[48px] h-[48px] rounded-full border-[1.5px] border-[#9A9AA0] flex items-center justify-center overflow-visible hover:border-white transition-colors"
            >
              <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-[#3A3A3E]">
                {displayAvatar ? (
                  <img
                    src={displayAvatar}
                    alt={profile.greetingName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User
                    className="w-[34px] h-[34px] text-[#E5E5E8] translate-y-[5px]"
                    strokeWidth={1.4}
                    fill="#E5E5E8"
                  />
                )}
              </div>
              <span className="absolute -bottom-[2px] -right-[2px] w-[18px] h-[18px] rounded-full bg-[#246BFD] border-[2px] border-black flex items-center justify-center text-white">
                <Camera className="w-[9.5px] h-[9.5px]" strokeWidth={2.4} />
              </span>
            </button>
          </div>
        </header>

        {/* Transient error or verification notice */}
        {authError && (
          <div className="mx-auto mt-1 px-4 max-w-md z-30">
            <div className="rounded-full bg-[#2A1414] border border-[#6E2C2C] px-4 py-1.5 text-xs text-[#FCA5A5] text-center">
              {authError}
            </div>
          </div>
        )}
        {verifiedToast && (
          <div className="mx-auto mt-1 px-4 max-w-md z-30">
            <div className="inline-flex items-center gap-2 rounded-full bg-[#261607] border border-[#724417] px-4 py-1.5 text-xs text-[#F5B06B] text-center">
              <ViquisVerifiedBadge size={14} />
              <span>{verifiedToast}</span>
            </div>
          </div>
        )}
        {seismicArmed && (
          <div className="mx-auto mt-1 px-4 z-30 flex justify-center">
            <button
              type="button"
              onClick={() => setActiveModal('seismic')}
              className="inline-flex items-center gap-2 rounded-full bg-[#2A1010] border border-red-500/50 px-3.5 py-1 text-[11.5px] font-semibold text-red-200 hover:bg-[#3A1414] transition-colors"
            >
              <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" aria-hidden="true" />
              <span>Alerta sismos activa · Anti-robo</span>
            </button>
          </div>
        )}

        {/* Center Scrollable Stage */}
        <main className="flex-1 overflow-y-auto viquis-scroll select-text">
          {showHero ? (
            <div className="min-h-full flex flex-col items-center justify-center px-4 pt-3 pb-2 text-center">
              {/* Exact Viquis swirling emblem */}
              <div className="relative flex flex-col items-center">
                <ViquisLogo size={218} className="w-[196px] h-[196px] sm:w-[218px] sm:h-[218px]" />
                {/* Small overlapping avatar directly below the bottom blue tip */}
                <button
                  type="button"
                  onClick={() => setActiveModal('profile')}
                  aria-label="Editar foto de avatar"
                  className="relative -mt-2 w-[28px] h-[28px] rounded-full border border-[#6E6E74] bg-[#3A3A3E] flex items-center justify-center hover:scale-105 transition-transform"
                >
                  <div className="w-full h-full rounded-full overflow-hidden flex items-center justify-center">
                    {displayAvatar ? (
                      <img
                        src={displayAvatar}
                        alt={profile.greetingName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User
                        className="w-[20px] h-[20px] text-[#E5E5E8] translate-y-[3px]"
                        strokeWidth={1.4}
                        fill="#E5E5E8"
                      />
                    )}
                  </div>
                  <span className="absolute -bottom-[2px] -right-[3px] w-[12px] h-[12px] rounded-full bg-[#246BFD] border-[1.5px] border-black flex items-center justify-center text-white">
                    <Camera className="w-[6.5px] h-[6.5px]" strokeWidth={2.5} />
                  </span>
                </button>
              </div>

              {/* Greeting Headline: "Hola, Viquis" + circular edit pencil button */}
              <div className="flex items-center justify-center gap-2.5 mt-1">
                {editingGreeting ? (
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={40}
                      autoFocus
                      value={greetingDraft}
                      onChange={(e) => setGreetingDraft(e.target.value)}
                      onBlur={handleSaveGreetingInline}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveGreetingInline();
                        if (e.key === 'Escape') {
                          setGreetingDraft(profile.greetingName);
                          setEditingGreeting(false);
                        }
                      }}
                      className="bg-[#18181B] border border-[#3F3F46] rounded-full px-4 py-1 text-[1.75rem] font-bold text-white text-center w-52 focus:outline-none focus:border-[#8B5CF6]"
                    />
                  </div>
                ) : (
                  <>
                    <h1 className="text-[2.25rem] sm:text-[2.4rem] leading-[1.1] font-bold tracking-[-0.025em] text-white">
                      Hola, {profile.greetingName}
                    </h1>
                    {isAdminVerified && (
                      <ViquisVerifiedBadge size={26} className="shrink-0" />
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setGreetingDraft(profile.greetingName);
                        setEditingGreeting(true);
                      }}
                      aria-label="Editar nombre del saludo"
                      className="w-[34px] h-[34px] rounded-full bg-[#1C1C1F] border border-[#343438] flex items-center justify-center text-[#E5E5EA] hover:bg-[#27272C] transition-colors shrink-0"
                    >
                      <Pencil className="w-[14px] h-[14px]" fill="currentColor" strokeWidth={1.2} />
                    </button>
                  </>
                )}
              </div>

              {/* Subtitle */}
              <p className="text-[16.5px] text-[#9A9AA0] font-normal mt-1 tracking-[-0.01em]">
                ¿Qué tienes en mente?
              </p>

              {/* Two capsule controls: • Equilibrado + 0 / 60 img */}
              <div className="flex items-center justify-center gap-2.5 mt-7">
                <button
                  type="button"
                  onClick={() => setActiveModal('mode')}
                  className="h-[42px] rounded-full bg-[#141416] border border-[#343438] px-4 flex items-center gap-2 text-[14.5px] font-medium text-[#E5E5EA] hover:bg-[#1E1E22] hover:border-[#46464C] transition-colors whitespace-nowrap shrink-0"
                >
                  <span className="w-[6px] h-[6px] rounded-full bg-[#9A9AA0]" aria-hidden="true" />
                  <span>{currentModeLabel}</span>
                  <SlidersHorizontal className="w-[16px] h-[16px] text-[#A8A8AE] ml-0.5" strokeWidth={1.7} />
                </button>

                <button
                  type="button"
                  onClick={() => setActiveModal('gallery')}
                  className="h-[42px] rounded-full bg-[#141416] border border-[#343438] px-4 flex items-center gap-2 text-[14.5px] text-[#E5E5EA] hover:bg-[#1E1E22] hover:border-[#46464C] transition-colors whitespace-nowrap shrink-0 tabular-nums"
                >
                  <ImageIcon className="w-[16px] h-[16px] text-[#B0B0B6]" strokeWidth={1.7} />
                  <span>
                    <strong className="font-semibold text-white">
                      {profile.imageCount.toLocaleString('es-CO')}
                    </strong>{' '}
                    <span className="text-[#9A9AA0]">
                      / {formatImageLimit(getPlanImageLimit(profile.plan))} img
                    </span>
                  </span>
                </button>
              </div>

              {/* Amber Safety Guidelines Capsule */}
              <button
                type="button"
                onClick={() => setActiveModal('safety')}
                className={`mt-4 h-[44px] rounded-full px-5 flex items-center gap-2.5 text-[14.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  profile.safetyEnabled
                    ? 'bg-[#261607] border border-[#724417] text-[#E29847] hover:bg-[#311D0A]'
                    : 'bg-[#18181B] border border-[#323238] text-[#A1A1AA] hover:bg-[#222226]'
                }`}
              >
                <span
                  className={`w-[11px] h-[11px] rounded-full shrink-0 ${
                    profile.safetyEnabled ? 'bg-[#F59220]' : 'bg-[#71717A]'
                  }`}
                  aria-hidden="true"
                />
                <span>
                  {profile.safetyEnabled
                    ? 'Lineamientos de seguridad activos'
                    : 'Lineamientos de seguridad en pausa'}
                </span>
              </button>

              {/* Google Sign-In Capsule */}
              <button
                type="button"
                onClick={() => {
                  if (uid) {
                    setActiveModal('profile');
                  } else {
                    handleGoogleSignIn();
                  }
                }}
                disabled={authLoading || !authReady}
                className="mt-4 h-[44px] rounded-full bg-[#171719] border border-[#343438] px-5 flex items-center gap-2.5 text-[15px] font-medium text-white hover:bg-[#222226] hover:border-[#4A4A52] transition-colors whitespace-nowrap shrink-0 disabled:opacity-70"
              >
                <GoogleGLogo size={18} />
                <span>
                  {authLoading
                    ? 'Conectando...'
                    : uid
                      ? `Conectado como ${profile.displayName.split(' ')[0]}`
                      : 'Continuar con Google'}
                </span>
                {isAdminVerified && (
                  <ViquisVerifiedBadge size={16} className="shrink-0" />
                )}
              </button>
            </div>
          ) : (
            <>
              <ChatFeed
                messages={messages}
                onRetry={(text) => handleSend(text)}
              />
              <div ref={feedEndRef} />
            </>
          )}
        </main>

        {/* Bottom Action Chips Row + Rounded Composer Dock */}
        <div className="w-full shrink-0 z-20">
          {/* Action chips row above the composer sheet */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-3.5 pt-2 pb-3">
            <button
              type="button"
              onClick={() => setActiveModal('memory')}
              className="h-[40px] rounded-full bg-[#0C0C0E] border border-[#2C2C30] px-3.5 flex items-center gap-2 text-[14.5px] font-medium text-[#E5E5EA] hover:bg-[#19191D] hover:border-[#3E3E46] transition-colors whitespace-nowrap shrink-0"
            >
              <Brain className="w-[18px] h-[18px] text-[#AD7DF8]" strokeWidth={1.6} />
              <span>Memoria IA</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('seismic')}
              className={`h-[40px] rounded-full border px-3.5 flex items-center gap-2 text-[14.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                seismicArmed
                  ? 'bg-[#2A1010] border-red-500/60 text-red-200 hover:bg-[#3A1414]'
                  : 'bg-[#0C0C0E] border-[#2C2C30] text-[#E5E5EA] hover:bg-[#19191D] hover:border-[#3E3E46]'
              }`}
            >
              <Siren
                className={`w-[18px] h-[18px] ${seismicArmed ? 'text-red-400 animate-pulse' : 'text-rose-400'}`}
                strokeWidth={1.6}
              />
              <span>Alerta sismos</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('video')}
              className="h-[40px] rounded-full bg-[#0C0C0E] border border-[#2C2C30] px-3.5 flex items-center gap-2 text-[14.5px] font-medium text-[#E5E5EA] hover:bg-[#19191D] hover:border-[#3E3E46] transition-colors whitespace-nowrap shrink-0"
            >
              <Clapperboard className="w-[18px] h-[18px] text-[#AD7DF8]" strokeWidth={1.6} />
              <span>Galería a video</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveModal('organize')}
              className="h-[40px] rounded-full bg-[#0C0C0E] border border-[#2C2C30] px-3.5 flex items-center gap-2 text-[14.5px] font-medium text-[#E5E5EA] hover:bg-[#19191D] hover:border-[#3E3E46] transition-colors whitespace-nowrap shrink-0"
            >
              <Folder className="w-[18px] h-[18px] text-[#AD7DF8]" strokeWidth={1.6} />
              <span>Organizar</span>
            </button>
          </div>

          {/* Bottom Composer Sheet — rounded top container matching the reference image */}
          <div className="bg-[#121214] border-t border-x border-[#323236] rounded-t-[30px] px-3 pt-3.5 pb-safe">
            {/* Attachment Previews */}
            {attachments.length > 0 && (
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-2.5">
                {attachments.map((att) => (
                  <div
                    key={att.id}
                    className="relative flex items-center gap-2 rounded-2xl bg-[#1D1D22] border border-[#32323A] p-1.5 pr-2.5 shrink-0"
                  >
                    {att.isImage && att.previewUrl ? (
                      <img
                        src={att.previewUrl}
                        alt={att.name}
                        className="w-10 h-10 rounded-xl object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-xl bg-[#27272E] flex items-center justify-center text-[#A78BFA]">
                        <FileText className="w-5 h-5" />
                      </div>
                    )}
                    <span className="text-xs text-[#E5E5EA] max-w-[110px] truncate">{att.name}</span>
                    <button
                      type="button"
                      onClick={() => setAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                      aria-label={`Quitar ${att.name}`}
                      className="w-5 h-5 rounded-full bg-[#32323A] text-white flex items-center justify-center hover:bg-[#484852]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Main Input Pill */}
            <div className="flex items-center gap-1.5 h-[52px] rounded-full bg-[#1B1B1E] border border-[#3C3C42] pl-1.5 pr-1.5 focus-within:border-[#52525B] transition-colors">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                aria-label="Adjuntar archivo o imagen"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#9E9EA6] hover:text-white hover:bg-[#2A2A2E] transition-colors shrink-0"
              >
                <Plus className="w-[22px] h-[22px]" strokeWidth={1.6} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,application/pdf,text/*"
                multiple
                className="hidden"
                onChange={handleFileInput}
              />

              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={isListening ? 'Escuchando...' : 'Hazle una pregunta a Viquis'}
                className="flex-1 min-w-0 bg-transparent text-[15.5px] text-white placeholder-[#7C7C84] focus:outline-none select-text"
              />

              <button
                type="button"
                onClick={() => setActiveModal('templates')}
                aria-label="Plantillas de texto"
                className="w-9 h-9 rounded-full flex items-center justify-center text-[#D5D5DA] hover:text-white hover:bg-[#2A2A2E] transition-colors shrink-0"
              >
                <FileText className="w-[20px] h-[20px]" strokeWidth={1.6} />
              </button>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={handleStopStreaming}
                  aria-label="Detener respuesta"
                  className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:bg-[#E5E5EA] transition-colors shrink-0"
                >
                  <Square className="w-4 h-4 fill-black" />
                </button>
              ) : hasDraftOrAttachment ? (
                <button
                  type="button"
                  onClick={() => handleSend()}
                  aria-label="Enviar pregunta"
                  className="w-10 h-10 rounded-full bg-white text-black flex items-center justify-center hover:bg-[#E5E5EA] transition-colors shrink-0"
                >
                  <ArrowUp className="w-5 h-5" strokeWidth={2.4} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleToggleVoice}
                  aria-label={isListening ? 'Detener dictado' : 'Hablar con Viquis'}
                  className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors shrink-0 ${
                    isListening
                      ? 'bg-[#8B5CF6] text-white'
                      : 'bg-[#343438] text-white hover:bg-[#44444A]'
                  }`}
                >
                  {isListening ? (
                    <div className="flex items-center gap-[2px] h-4">
                      <span className="w-[2px] h-3 bg-white rounded-full animate-wave-bar" />
                      <span className="w-[2px] h-4 bg-white rounded-full animate-wave-bar [animation-delay:0.15s]" />
                      <span className="w-[2px] h-3 bg-white rounded-full animate-wave-bar [animation-delay:0.3s]" />
                    </div>
                  ) : (
                    <AudioLines className="w-[20px] h-[20px]" strokeWidth={1.9} />
                  )}
                </button>
              )}
            </div>

            {/* Bottom 3-item dock row matching the reference image pixel-for-pixel */}
            <div className="flex items-center gap-2 mt-3">
              <button
                type="button"
                onClick={handleNewChat}
                aria-label="Inicio / Nueva conversación"
                className="w-[50px] h-[50px] rounded-full bg-[#111113] border border-[#2F2F34] flex items-center justify-center shrink-0 hover:bg-[#1E1E22] transition-colors"
              >
                <ViquisLogo size={36} />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('connect')}
                className="flex-1 min-w-0 h-[50px] rounded-[16px] bg-[#161618] border border-[#343438] px-3 flex items-center gap-2.5 text-left hover:bg-[#202024] transition-colors"
              >
                <LayoutGrid className="w-[20px] h-[20px] text-[#B8B8BE] shrink-0" strokeWidth={1.5} />
                <div className="min-w-0 leading-tight">
                  <div className="text-[14px] font-semibold text-white truncate">Conectar</div>
                  <div className="text-[11px] text-[#9A9AA0] truncate">
                    aplicaciones con Viquis
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('pro')}
                className="h-[50px] rounded-[16px] bg-[#161618] border border-[#343438] px-2.5 flex items-center gap-2 text-left shrink-0 hover:bg-[#202024] transition-colors"
              >
                <ViquisLogo size={30} />
                <div className="leading-[1.15]">
                  <div className="text-[13px] font-medium text-white whitespace-nowrap">
                    Pagar Pro de
                  </div>
                  <div className="text-[13px] font-medium text-white whitespace-nowrap">
                    Viquis
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* All functional modals & drawers */}
      <ViquisModals
        activeModal={activeModal}
        onClose={() => setActiveModal(null)}
        onOpenModal={(m) => setActiveModal(m)}
        profile={profile}
        customAvatar={customAvatar}
        isSignedIn={Boolean(uid)}
        isAdminAccount={isAdminAccount}
        isAdminVerified={isAdminVerified}
        authEmail={authEmail}
        authLoading={authLoading}
        onGoogleSignIn={handleGoogleSignIn}
        onSignOut={handleSignOut}
        onUpdateProfile={handleUpdateProfile}
        onAdminSelectPlan={handleAdminSelectPlan}
        onUploadAvatar={handleUploadAvatar}
        onClearAvatar={handleClearAvatar}
        chats={chats}
        activeChatId={activeChatId}
        folders={folders}
        onNewChat={handleNewChat}
        onSelectChat={handleSelectChat}
        onDeleteChat={handleDeleteChat}
        onTogglePinChat={handleTogglePinChat}
        onMoveChat={handleMoveChat}
        onCreateFolder={handleCreateFolder}
        onDeleteFolder={handleDeleteFolder}
        memories={memories}
        onAddMemory={handleAddMemory}
        onToggleMemory={handleToggleMemory}
        onDeleteMemory={handleDeleteMemory}
        onUseTemplate={(prompt) => {
          setInputValue(prompt);
          window.setTimeout(() => inputRef.current?.focus(), 60);
        }}
        onAttachImageFromModal={(file) => {
          processAttachedFiles([file]);
          window.setTimeout(() => inputRef.current?.focus(), 60);
        }}
        sessionGallery={sessionGallery}
        savedStoryboards={savedStoryboards}
        onSaveStoryboard={handleSaveStoryboard}
        seismicArmed={seismicArmed}
        seismicSettings={seismicSettings}
        seismicMotionLevel={seismicMotionLevel}
        seismicMotionStatus={seismicMotionStatus}
        earthquakes={earthquakes}
        quakesLoading={quakesLoading}
        quakesError={quakesError}
        quakesLastCheckedAtMs={quakesLastCheckedAtMs}
        userLocation={userLocation}
        locationLoading={locationLoading}
        onToggleSeismicArmed={handleToggleSeismicArmed}
        onUpdateSeismicSettings={handleUpdateSeismicSettings}
        onTriggerSeismicTest={handleTriggerSeismicTest}
        onRefreshQuakes={() => void refreshEarthquakes(false)}
        onRequestLocation={handleRequestLocation}
        onClearLocation={handleClearLocation}
      />

      {activeAlarm && (
        <EmergencyAlarmOverlay alarm={activeAlarm} onStop={stopAlarm} />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ViquisWorkspace />
    </ErrorBoundary>
  );
}
