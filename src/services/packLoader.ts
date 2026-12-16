import { normalizeBankSubtopics } from '../data/subtopicMatcher';
import { PhysicsQuestion } from '../types/models';
import { phyzixDb } from './db';

export interface StaticPackDescriptor {
  id: string;
  title: string;
  description: string;
  file: string;
  questionCount: number;
}

export interface StaticPackManifest {
  version: number;
  updatedAt: string;
  packs: StaticPackDescriptor[];
}

export interface PackSyncResult {
  packsLoaded: number;
  questionsAdded: number;
}

/**
 * Fetches static JSON PYQ packs from ./data/manifest.json and upserts any missing
 * pack questions into IndexedDB without overwriting user progress or edits.
 */
export async function syncStaticPyqPacks(): Promise<PackSyncResult> {
  if (typeof fetch !== 'function') {
    return { packsLoaded: 0, questionsAdded: 0 };
  }

  let manifest: StaticPackManifest;
  try {
    const res = await fetch('./data/manifest.json', { cache: 'no-cache' });
    if (!res.ok) {
      return { packsLoaded: 0, questionsAdded: 0 };
    }
    manifest = (await res.json()) as StaticPackManifest;
  } catch {
    return { packsLoaded: 0, questionsAdded: 0 };
  }

  if (!Array.isArray(manifest.packs) || manifest.packs.length === 0) {
    return { packsLoaded: 0, questionsAdded: 0 };
  }

  const existing = await phyzixDb.getAllQuestions();
  const existingIds = new Set(existing.map((q) => q.id));

  let packsLoaded = 0;
  let questionsAdded = 0;

  for (const pack of manifest.packs) {
    try {
      const packRes = await fetch(`./data/${pack.file}`, { cache: 'no-cache' });
      if (!packRes.ok) continue;
      const items = (await packRes.json()) as PhysicsQuestion[];
      if (!Array.isArray(items)) continue;
      packsLoaded += 1;

      const missing = items.filter((q) => q && q.id && !existingIds.has(q.id));
      if (missing.length > 0) {
        const normalized = normalizeBankSubtopics(missing).allQuestions;
        await phyzixDb.putQuestions(normalized);
        for (const q of normalized) {
          existingIds.add(q.id);
        }
        questionsAdded += normalized.length;
      }
    } catch {
      // Skip unavailable optional packs cleanly
    }
  }

  return { packsLoaded, questionsAdded };
}
