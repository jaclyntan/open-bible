import { BOOKS } from './data/books';

const chaptersOf = new Map(BOOKS.map((b) => [b.id, b.chapters]));
import { isDayKey } from './data/devotional';
import { sanitizePlan, type Plan } from './data/plans';
import { usePlans } from './state/plans';
import { HL_COLORS, pkey, useStudy, vkey, type Favourite, type Highlight, type HlColor, type Like, type Note } from './state/study';

const APP = 'open-bible';
const SCHEMA = 1;
const MAX_NOTE = 500;

export interface Backup {
  app: typeof APP;
  schema: number;
  exportedAt: string;
  highlights: Highlight[];
  notes: Note[];
  /** Liked devotionals. Backups made before they existed do not have it. */
  likes?: Like[];
  /** Favourite passages. Backups made before they existed do not have it. */
  favourites?: Favourite[];
  /** Reading plans. Backups made before they existed do not have it. */
  plans?: Plan[];
}

export function buildBackup(): Backup {
  const { highlights, notes, likes, favourites } = useStudy.getState();
  return { app: APP, schema: SCHEMA, exportedAt: new Date().toISOString(), highlights: Object.values(highlights), notes, likes: Object.values(likes), favourites: Object.values(favourites), plans: usePlans.getState().plans };
}

export function downloadBackup() {
  const blob = new Blob([JSON.stringify(buildBackup(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `open-bible-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

const ids = new Set(BOOKS.map((b) => b.id));
const isInt = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;
const str = (v: unknown): v is string => typeof v === 'string';

/** Reads a backup and returns only the valid records. Throws if the file is not an Open Bible backup. */
export function parseBackup(text: string): { highlights: Highlight[]; notes: Note[]; likes: Like[]; favourites: Favourite[]; plans: Plan[]; skipped: number } {
  let raw: any;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('invalid');
  }
  if (!raw || raw.app !== APP || typeof raw.schema !== 'number' || raw.schema > SCHEMA) throw new Error('invalid');

  let skipped = 0;
  const highlights: Highlight[] = [];
  for (const h of Array.isArray(raw.highlights) ? raw.highlights : []) {
    if (!h || !ids.has(h.book) || !isInt(h.chapter) || h.chapter > chaptersOf.get(h.book)! || !isInt(h.verse) || !HL_COLORS.includes(h.color as HlColor)) {
      skipped++;
      continue;
    }
    highlights.push({
      key: vkey(h.book, h.chapter, h.verse),
      book: h.book,
      chapter: h.chapter,
      verse: h.verse,
      color: h.color,
      text: str(h.text) ? h.text : '',
      versionId: str(h.versionId) ? h.versionId : '',
      createdAt: Number.isFinite(h.createdAt) ? h.createdAt : Date.now(),
      ...(Number.isFinite(h.updatedAt) ? { updatedAt: h.updatedAt } : {}),
    });
  }

  const notes: Note[] = [];
  for (const n of Array.isArray(raw.notes) ? raw.notes : []) {
    if (!n || !str(n.id) || !str(n.text) || !ids.has(n.book) || !isInt(n.chapter) || n.chapter > chaptersOf.get(n.book)! || !isInt(n.verseStart) || !isInt(n.verseEnd)) {
      skipped++;
      continue;
    }
    notes.push({
      id: n.id,
      book: n.book,
      chapter: n.chapter,
      verseStart: Math.min(n.verseStart, n.verseEnd),
      verseEnd: Math.max(n.verseStart, n.verseEnd),
      text: n.text.slice(0, MAX_NOTE),
      excerpt: str(n.excerpt) ? n.excerpt : '',
      versionId: str(n.versionId) ? n.versionId : '',
      createdAt: Number.isFinite(n.createdAt) ? n.createdAt : Date.now(),
      ...(Number.isFinite(n.updatedAt) ? { updatedAt: n.updatedAt } : {}),
    });
  }

  const likes: Like[] = [];
  for (const l of Array.isArray(raw.likes) ? raw.likes : []) {
    if (!l || !isDayKey(l.key)) {
      skipped++;
      continue;
    }
    likes.push({
      key: l.key,
      createdAt: Number.isFinite(l.createdAt) ? l.createdAt : Date.now(),
      ...(Number.isFinite(l.updatedAt) ? { updatedAt: l.updatedAt } : {}),
    });
  }
  const favourites: Favourite[] = [];
  for (const f of Array.isArray(raw.favourites) ? raw.favourites : []) {
    if (!f || !ids.has(f.book) || !isInt(f.chapter) || f.chapter > chaptersOf.get(f.book)! || !isInt(f.verseStart) || !isInt(f.verseEnd)) {
      skipped++;
      continue;
    }
    const v1 = Math.min(f.verseStart, f.verseEnd);
    const v2 = Math.max(f.verseStart, f.verseEnd);
    favourites.push({
      id: pkey(f.book, f.chapter, v1, v2),
      book: f.book,
      chapter: f.chapter,
      verseStart: v1,
      verseEnd: v2,
      text: str(f.text) ? f.text : '',
      versionId: str(f.versionId) ? f.versionId : '',
      createdAt: Number.isFinite(f.createdAt) ? f.createdAt : Date.now(),
      ...(Number.isFinite(f.updatedAt) ? { updatedAt: f.updatedAt } : {}),
    });
  }
  const plans: Plan[] = [];
  for (const raw_ of Array.isArray(raw.plans) ? raw.plans : []) {
    const plan = sanitizePlan(raw_);
    if (plan) plans.push(plan);
    else skipped++;
  }
  return { highlights, notes, likes, favourites, plans, skipped };
}
