import { normalizeBankSubtopics } from '../data/subtopicMatcher';
import {
  AppSettings,
  CachedGeminiSolution,
  DEFAULT_APP_SETTINGS,
  MediaBlobRecord,
  PhysicsQuestion,
  QuestionUserState,
  TestAttempt,
} from '../types/models';
import { base64ToBlob, blobToBase64 } from '../utils/imageCompression';

const DB_NAME = 'phyzix-db-v1';
const DB_VERSION = 1;
const SETTINGS_KEY = 'phyzix.settings.v1';

type StoreName =
  | 'questions'
  | 'questionStates'
  | 'solutions'
  | 'mediaBlobs'
  | 'tests';

const ALL_STORES: StoreName[] = [
  'questions',
  'questionStates',
  'solutions',
  'mediaBlobs',
  'tests',
];

const memoryStores: Record<StoreName, Map<string, unknown>> = {
  questions: new Map(),
  questionStates: new Map(),
  solutions: new Map(),
  mediaBlobs: new Map(),
  tests: new Map(),
};

let dbPromise: Promise<IDBDatabase | null> | null = null;

function isIndexedDbSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.indexedDB !== 'undefined' &&
    window.indexedDB !== null
  );
}

async function openDatabase(): Promise<IDBDatabase | null> {
  if (!isIndexedDbSupported()) {
    return null;
  }
  if (dbPromise) {
    return dbPromise;
  }

  dbPromise = new Promise<IDBDatabase | null>((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        const db = request.result;

        if (!db.objectStoreNames.contains('questions')) {
          const store = db.createObjectStore('questions', { keyPath: 'id' });
          store.createIndex('chapterId', 'chapterId', { unique: false });
          store.createIndex('exam', 'exam', { unique: false });
        }
        if (!db.objectStoreNames.contains('questionStates')) {
          db.createObjectStore('questionStates', { keyPath: 'questionId' });
        }
        if (!db.objectStoreNames.contains('solutions')) {
          db.createObjectStore('solutions', { keyPath: 'questionId' });
        }
        if (!db.objectStoreNames.contains('mediaBlobs')) {
          db.createObjectStore('mediaBlobs', { keyPath: 'blobKey' });
        }
        if (!db.objectStoreNames.contains('tests')) {
          db.createObjectStore('tests', { keyPath: 'id' });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
      request.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });

  return dbPromise;
}

function getKeyField(store: StoreName): string {
  switch (store) {
    case 'questions':
    case 'tests':
      return 'id';
    case 'questionStates':
    case 'solutions':
      return 'questionId';
    case 'mediaBlobs':
      return 'blobKey';
  }
}

async function idbGetAll<T>(storeName: StoreName): Promise<T[]> {
  const db = await openDatabase();
  if (!db) {
    return Array.from(memoryStores[storeName].values()) as T[];
  }
  return new Promise<T[]>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet<T>(
  storeName: StoreName,
  key: string,
): Promise<T | undefined> {
  const db = await openDatabase();
  if (!db) {
    return memoryStores[storeName].get(key) as T | undefined;
  }
  return new Promise<T | undefined>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T extends object>(
  storeName: StoreName,
  value: T,
): Promise<void> {
  const db = await openDatabase();
  const keyField = getKeyField(storeName);
  const key = String((value as Record<string, unknown>)[keyField]);
  if (!db) {
    memoryStores[storeName].set(key, value);
    return;
  }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbPutMany<T extends object>(
  storeName: StoreName,
  values: T[],
): Promise<void> {
  if (values.length === 0) return;
  const db = await openDatabase();
  const keyField = getKeyField(storeName);
  if (!db) {
    for (const item of values) {
      const key = String((item as Record<string, unknown>)[keyField]);
      memoryStores[storeName].set(key, item);
    }
    return;
  }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    for (const item of values) {
      store.put(item);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(storeName: StoreName, key: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    memoryStores[storeName].delete(key);
    return;
  }
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbClearAll(): Promise<void> {
  const db = await openDatabase();
  for (const store of ALL_STORES) {
    memoryStores[store].clear();
  }
  if (!db) return;
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(ALL_STORES, 'readwrite');
    for (const store of ALL_STORES) {
      tx.objectStore(store).clear();
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// ==================== Domain Repository API ====================

export const phyzixDb = {
  // Questions
  getAllQuestions: () => idbGetAll<PhysicsQuestion>('questions'),
  getQuestion: (id: string) => idbGet<PhysicsQuestion>('questions', id),
  putQuestion: (question: PhysicsQuestion) => idbPut('questions', question),
  putQuestions: (questions: PhysicsQuestion[]) =>
    idbPutMany('questions', questions),
  deleteQuestion: (id: string) => idbDelete('questions', id),

  // Question User States
  getAllQuestionStates: () => idbGetAll<QuestionUserState>('questionStates'),
  getQuestionState: (questionId: string) =>
    idbGet<QuestionUserState>('questionStates', questionId),
  putQuestionState: (state: QuestionUserState) =>
    idbPut('questionStates', state),
  putQuestionStates: (states: QuestionUserState[]) =>
    idbPutMany('questionStates', states),

  // Cached Gemini Solutions
  getAllSolutions: () => idbGetAll<CachedGeminiSolution>('solutions'),
  getSolution: (questionId: string) =>
    idbGet<CachedGeminiSolution>('solutions', questionId),
  putSolution: (solution: CachedGeminiSolution) =>
    idbPut('solutions', solution),
  deleteSolution: (questionId: string) => idbDelete('solutions', questionId),

  // Media Blobs (Question Diagrams + AI FBD Images)
  getAllMediaBlobs: () => idbGetAll<MediaBlobRecord>('mediaBlobs'),
  getMediaBlob: (blobKey: string) =>
    idbGet<MediaBlobRecord>('mediaBlobs', blobKey),
  saveMediaBlob: async (params: {
    blobKey: string;
    blob: Blob;
    mimeType?: string;
    kind: 'question_diagram' | 'solution_diagram';
  }): Promise<MediaBlobRecord> => {
    const record: MediaBlobRecord = {
      blobKey: params.blobKey,
      mimeType: params.mimeType || params.blob.type || 'image/png',
      blob: params.blob,
      kind: params.kind,
      createdAt: new Date().toISOString(),
    };
    await idbPut('mediaBlobs', record);
    return record;
  },
  deleteMediaBlob: (blobKey: string) => idbDelete('mediaBlobs', blobKey),

  // Tests
  getAllTests: () => idbGetAll<TestAttempt>('tests'),
  getTest: (id: string) => idbGet<TestAttempt>('tests', id),
  putTest: (attempt: TestAttempt) => idbPut('tests', attempt),
  deleteTest: (id: string) => idbDelete('tests', id),

  // Test/Reset Utility
  clearAll: idbClearAll,
};

// ==================== Settings Storage (localStorage) ====================

export function loadAppSettings(): AppSettings {
  if (typeof window === 'undefined') {
    return { ...DEFAULT_APP_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_APP_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_APP_SETTINGS,
      ...parsed,
      diagramMode: parsed.diagramMode === 'svg' ? 'svg' : 'image',
    };
  } catch {
    return { ...DEFAULT_APP_SETTINGS };
  }
}

export function saveAppSettings(settings: AppSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore quota errors in restricted storage environments
  }
}

// ==================== Full JSON Backup Export & Import ====================

export interface SerializedMediaBlob {
  blobKey: string;
  mimeType: string;
  kind: 'question_diagram' | 'solution_diagram';
  base64: string;
  createdAt: string;
}

export interface PhyzixBackupArchive {
  schemaVersion: 1;
  app: 'phyzix';
  exportedAt: string;
  includeAiDiagramBlobs: boolean;
  questions: PhysicsQuestion[];
  questionStates: QuestionUserState[];
  solutions: CachedGeminiSolution[];
  tests: TestAttempt[];
  mediaBlobs: SerializedMediaBlob[];
}

export interface ExportBackupOptions {
  /**
   * Uploaded question diagram blobs are ALWAYS included.
   * Set true to also embed cached AI-generated solution diagram PNGs/JPEGs
   * (default false to keep mobile JSON backups fast and lightweight).
   */
  includeAiDiagramBlobs?: boolean;
}

export async function exportBackupArchive(
  options: ExportBackupOptions = {},
): Promise<PhyzixBackupArchive> {
  const includeAiDiagramBlobs = Boolean(options.includeAiDiagramBlobs);

  const [questions, questionStates, solutions, tests, allBlobs] =
    await Promise.all([
      phyzixDb.getAllQuestions(),
      phyzixDb.getAllQuestionStates(),
      phyzixDb.getAllSolutions(),
      phyzixDb.getAllTests(),
      phyzixDb.getAllMediaBlobs(),
    ]);

  // Always preserve uploaded question diagram blobs; AI solution diagram PNGs are opt-in
  const selectedBlobs = allBlobs.filter(
    (entry) =>
      entry.kind === 'question_diagram' ||
      (includeAiDiagramBlobs && entry.kind === 'solution_diagram'),
  );

  const serializedBlobs: SerializedMediaBlob[] = [];
  for (const entry of selectedBlobs) {
    const base64 = await blobToBase64(entry.blob);
    serializedBlobs.push({
      blobKey: entry.blobKey,
      mimeType: entry.mimeType,
      kind: entry.kind,
      base64,
      createdAt: entry.createdAt,
    });
  }

  return {
    schemaVersion: 1,
    app: 'phyzix',
    exportedAt: new Date().toISOString(),
    includeAiDiagramBlobs,
    questions,
    questionStates,
    solutions,
    tests,
    mediaBlobs: serializedBlobs,
  };
}

export interface ImportBackupSummary {
  questionsRestored: number;
  statesRestored: number;
  solutionsRestored: number;
  testsRestored: number;
  blobsRestored: number;
}

export async function importBackupArchive(
  rawJson: string,
): Promise<ImportBackupSummary> {
  let parsed: Partial<PhyzixBackupArchive>;
  try {
    parsed = JSON.parse(rawJson) as Partial<PhyzixBackupArchive>;
  } catch {
    throw new Error('Invalid backup JSON file.');
  }

  if (parsed.app !== 'phyzix' || parsed.schemaVersion !== 1) {
    throw new Error(
      'Unsupported backup format. Please select a valid Phyzix backup JSON.',
    );
  }

  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions : [];
  const questions = normalizeBankSubtopics(rawQuestions).allQuestions;
  const questionStates = Array.isArray(parsed.questionStates)
    ? parsed.questionStates
    : [];
  const solutions = Array.isArray(parsed.solutions) ? parsed.solutions : [];
  const tests = Array.isArray(parsed.tests) ? parsed.tests : [];
  const mediaBlobs = Array.isArray(parsed.mediaBlobs) ? parsed.mediaBlobs : [];

  await phyzixDb.putQuestions(questions);
  await phyzixDb.putQuestionStates(questionStates);
  for (const sol of solutions) {
    await phyzixDb.putSolution(sol);
  }
  for (const test of tests) {
    await phyzixDb.putTest(test);
  }

  let blobsRestored = 0;
  for (const item of mediaBlobs) {
    if (!item.blobKey || !item.base64) continue;
    const blob = base64ToBlob(item.base64, item.mimeType || 'image/png');
    await phyzixDb.saveMediaBlob({
      blobKey: item.blobKey,
      blob,
      mimeType: item.mimeType || 'image/png',
      kind:
        item.kind === 'solution_diagram'
          ? 'solution_diagram'
          : 'question_diagram',
    });
    blobsRestored += 1;
  }

  return {
    questionsRestored: questions.length,
    statesRestored: questionStates.length,
    solutionsRestored: solutions.length,
    testsRestored: tests.length,
    blobsRestored,
  };
}
