import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  ChatFolder,
  ChatMessage,
  ChatThread,
  FolderColor,
  MemoryCategory,
  MemoryItem,
  StoryboardResult,
  UserProfile,
  ViquisMode,
  ViquisPersona,
  ViquisPlan,
} from '../types';

const VALID_PLANS: ViquisPlan[] = [
  'free',
  'pro',
  'plus',
  'lite',
  'ultra',
  'premium',
  'hacker',
  'admin',
];

const ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function clamp(str: string, max: number): string {
  return str.trim().slice(0, max);
}

function safeHttpsUrl(url?: string | null): string {
  if (!url) return '';
  return url.startsWith('https://') ? url.slice(0, 500) : '';
}

export function generateSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const id = `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
  return id.slice(0, 64);
}

export async function loadOrCreateUserProfile(
  uid: string,
  displayName: string,
  photoUrl?: string | null,
): Promise<UserProfile> {
  const path = `users/${uid}`;
  if (!ID_PATTERN.test(uid)) {
    throw new Error('Identificador de usuario inválido.');
  }

  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      return {
        ownerId: uid,
        displayName: String(d.displayName || displayName || 'Usuario'),
        greetingName: String(d.greetingName || 'Viquis'),
        photoUrl: typeof d.photoUrl === 'string' ? d.photoUrl : undefined,
        plan: (VALID_PLANS.includes(d.plan) ? d.plan : 'free') as ViquisPlan,
        mode: (['rapido', 'equilibrado', 'profundo'].includes(d.mode) ? d.mode : 'equilibrado') as ViquisMode,
        persona: (['asistente', 'tutor', 'programador', 'creativo'].includes(d.persona) ? d.persona : 'asistente') as ViquisPersona,
        imageCount: typeof d.imageCount === 'number' ? Math.min(3000000, Math.max(0, Math.floor(d.imageCount))) : 0,
        safetyEnabled: typeof d.safetyEnabled === 'boolean' ? d.safetyEnabled : true,
        webSearchEnabled: typeof d.webSearchEnabled === 'boolean' ? d.webSearchEnabled : false,
        urlContextEnabled: typeof d.urlContextEnabled === 'boolean' ? d.urlContextEnabled : false,
        memoryEnabled: typeof d.memoryEnabled === 'boolean' ? d.memoryEnabled : true,
        adminVerified: d.adminVerified === true,
      };
    }

    const firstWord = clamp(displayName.split(' ')[0] || 'Viquis', 40) || 'Viquis';
    const initial: UserProfile = {
      ownerId: uid,
      displayName: clamp(displayName || 'Usuario Viquis', 80) || 'Usuario Viquis',
      greetingName: firstWord,
      photoUrl: safeHttpsUrl(photoUrl),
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

    await setDoc(ref, {
      ...initial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateAdminVerified(uid: string, verified: boolean): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      adminVerified: Boolean(verified),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateAdminPlan(uid: string, plan: ViquisPlan): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      plan,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfileFields(
  uid: string,
  fields: Partial<
    Pick<
      UserProfile,
      | 'displayName'
      | 'greetingName'
      | 'photoUrl'
      | 'mode'
      | 'persona'
      | 'imageCount'
      | 'safetyEnabled'
      | 'webSearchEnabled'
      | 'urlContextEnabled'
      | 'memoryEnabled'
    >
  >,
): Promise<void> {
  const path = `users/${uid}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.displayName !== undefined) payload.displayName = clamp(fields.displayName, 80) || 'Usuario';
  if (fields.greetingName !== undefined) payload.greetingName = clamp(fields.greetingName, 40) || 'Viquis';
  if (fields.photoUrl !== undefined) payload.photoUrl = safeHttpsUrl(fields.photoUrl);
  if (fields.mode !== undefined) payload.mode = fields.mode;
  if (fields.persona !== undefined) payload.persona = fields.persona;
  if (fields.imageCount !== undefined) {
    payload.imageCount = Math.min(3000000, Math.max(0, Math.floor(fields.imageCount)));
  }
  if (fields.safetyEnabled !== undefined) payload.safetyEnabled = Boolean(fields.safetyEnabled);
  if (fields.webSearchEnabled !== undefined) payload.webSearchEnabled = Boolean(fields.webSearchEnabled);
  if (fields.urlContextEnabled !== undefined) payload.urlContextEnabled = Boolean(fields.urlContextEnabled);
  if (fields.memoryEnabled !== undefined) payload.memoryEnabled = Boolean(fields.memoryEnabled);

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Folders ---
export async function fetchFolders(uid: string): Promise<ChatFolder[]> {
  const path = `users/${uid}/folders`;
  try {
    const q = query(collection(db, 'users', uid, 'folders'), where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: uid,
          name: String(data.name || ''),
          color: (data.color as FolderColor) || 'purple',
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createFolder(uid: string, name: string, color: FolderColor): Promise<ChatFolder> {
  const id = generateSafeId('fld');
  const cleanName = clamp(name, 60) || 'Nueva carpeta';
  const path = `users/${uid}/folders/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'folders', id), {
      ownerId: uid,
      name: cleanName,
      color,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ownerId: uid, name: cleanName, color, createdAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeFolder(uid: string, folderId: string): Promise<void> {
  const path = `users/${uid}/folders/${folderId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Chats ---
export async function fetchChats(uid: string): Promise<ChatThread[]> {
  const path = `users/${uid}/chats`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats'),
      where('ownerId', '==', uid),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: uid,
          title: String(data.title || 'Conversación'),
          folderId: typeof data.folderId === 'string' && data.folderId ? data.folderId : undefined,
          mode: (['rapido', 'equilibrado', 'profundo'].includes(data.mode) ? data.mode : 'equilibrado') as ViquisMode,
          persona: (['asistente', 'tutor', 'programador', 'creativo'].includes(data.persona) ? data.persona : 'asistente') as ViquisPersona,
          pinned: Boolean(data.pinned),
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createChatThread(
  uid: string,
  title: string,
  mode: ViquisMode,
  persona: ViquisPersona,
  folderId?: string,
): Promise<ChatThread> {
  const id = generateSafeId('cht');
  const cleanTitle = clamp(title, 120) || 'Nueva conversación';
  const path = `users/${uid}/chats/${id}`;
  const data: Record<string, unknown> = {
    ownerId: uid,
    title: cleanTitle,
    mode,
    persona,
    pinned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (folderId && ID_PATTERN.test(folderId)) {
    data.folderId = folderId;
  }
  try {
    await setDoc(doc(db, 'users', uid, 'chats', id), data);
    const now = Date.now();
    return { id, ownerId: uid, title: cleanTitle, folderId, mode, persona, pinned: false, createdAtMs: now, updatedAtMs: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function moveChatToFolder(uid: string, chatId: string, folderId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      folderId: folderId && ID_PATTERN.test(folderId) ? folderId : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function togglePinChat(uid: string, chatId: string, pinned: boolean): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      pinned: Boolean(pinned),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameChatThread(uid: string, chatId: string, title: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'chats', chatId), {
      title: clamp(title, 120) || 'Conversación',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeChatThread(uid: string, chatId: string): Promise<void> {
  const path = `users/${uid}/chats/${chatId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'chats', chatId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Messages ---
export async function fetchChatMessages(uid: string, chatId: string): Promise<ChatMessage[]> {
  const path = `users/${uid}/chats/${chatId}/messages`;
  try {
    const q = query(
      collection(db, 'users', uid, 'chats', chatId, 'messages'),
      where('ownerId', '==', uid),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          chatId,
          role: (data.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
          text: String(data.text || ''),
          attachmentNames: Array.isArray(data.attachmentNames) ? data.attachmentNames.map(String) : undefined,
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => a.createdAtMs - b.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveChatMessage(
  uid: string,
  chatId: string,
  role: 'user' | 'assistant',
  text: string,
  attachmentNames?: string[],
): Promise<string> {
  const id = generateSafeId('msg');
  const path = `users/${uid}/chats/${chatId}/messages/${id}`;
  const cleanAttachments = attachmentNames
    ?.slice(0, 10)
    .map((n) => clamp(n, 120))
    .filter(Boolean);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    chatId,
    role,
    text: text.slice(0, 20000),
    createdAt: serverTimestamp(),
  };
  if (cleanAttachments && cleanAttachments.length > 0) {
    payload.attachmentNames = cleanAttachments;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'chats', chatId, 'messages', id), payload);
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Memories ---
export async function fetchMemories(uid: string): Promise<MemoryItem[]> {
  const path = `users/${uid}/memories`;
  try {
    const q = query(
      collection(db, 'users', uid, 'memories'),
      where('ownerId', '==', uid),
      limit(60),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ownerId: uid,
          content: String(data.content || ''),
          category: (['preferencia', 'proyecto', 'estilo', 'dato'].includes(data.category)
            ? data.category
            : 'dato') as MemoryCategory,
          active: Boolean(data.active),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createMemory(
  uid: string,
  content: string,
  category: MemoryCategory,
): Promise<MemoryItem> {
  const id = generateSafeId('mem');
  const cleanContent = clamp(content, 500);
  const path = `users/${uid}/memories/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'memories', id), {
      ownerId: uid,
      content: cleanContent,
      category,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id, ownerId: uid, content: cleanContent, category, active: true, createdAtMs: Date.now() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleMemoryActive(uid: string, memoryId: string, active: boolean): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'memories', memoryId), {
      active: Boolean(active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeMemory(uid: string, memoryId: string): Promise<void> {
  const path = `users/${uid}/memories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'memories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Storyboards ---
export async function saveStoryboardRecord(uid: string, sb: StoryboardResult): Promise<void> {
  const id = ID_PATTERN.test(sb.id) ? sb.id : generateSafeId('stb');
  const path = `users/${uid}/storyboards/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'storyboards', id), {
      ownerId: uid,
      title: clamp(sb.title, 120) || 'Guión de video',
      style: clamp(sb.style, 60) || 'Cinematográfico',
      totalDuration: clamp(sb.totalDuration, 40) || '30s',
      scenesCount: Math.min(20, Math.max(1, sb.scenes.length)),
      summary: clamp(sb.summary, 8000) || 'Storyboard generado por Viquis.',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchStoryboards(uid: string): Promise<Array<{ id: string; title: string; style: string; totalDuration: string; scenesCount: number; summary: string; createdAtMs: number }>> {
  const path = `users/${uid}/storyboards`;
  try {
    const q = query(
      collection(db, 'users', uid, 'storyboards'),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || 'Guión de video'),
          style: String(data.style || 'Cinematográfico'),
          totalDuration: String(data.totalDuration || '30s'),
          scenesCount: Number(data.scenesCount || 1),
          summary: String(data.summary || ''),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
