import { describe, expect, test } from 'bun:test';
import type { AtlasLibraryResponse, FamilyReportProjection, ParentChildSummary } from '../src/api/types';
import { chapterIdFor, toBundle } from '../src/workspaces/parent/report/fromPlatform';

const pick = (id: string, organ?: string) => ({
  id, type: 'story', title: id, summary: null, url: `/atlas/${id}`, imageUrl: null, imageAlt: null,
  readingMinutes: 3, topics: [], why: 'Picked for the dental finding', ...(organ ? { organ } : {}),
});

const library = {
  items: [],
  age: 7,
  atlas: { stories: [pick('story-teeth', 'DENTAL')], practices: [pick('brush-2-2')], chapters: [], habits: [], libraryVersion: 'v1' },
  guides: {
    mouth: {
      chapterId: 'mouth', chapterTitle: 'The mouth', imageUrl: null, atAge: null, wonder: null,
      nurture: [{ title: 'Brush twice', body: 'Two minutes, morning and night.' }], watch: [], ask: [], flags: [], keep: [],
    },
  },
  access: { full: true, until: 1_900_000_000_000, days: 30 },
} as unknown as AtlasLibraryResponse;

const child = { id: 'c1', fullName: 'Asha Rao' } as unknown as ParentChildSummary;
const report = {
  lanes: [],
  atAGlance: [{ organ: 'DENTAL', status: 'needs_attention', label: 'Dental caries', lane: 'dental' }],
  approvedFindings: [{ organ: 'DENTAL', label: 'Dental caries', severity: 'moderate' }],
} as unknown as FamilyReportProjection;

describe('Atlas in the parent report bundle', () => {
  test('maps findings to Atlas chapters', () => {
    expect(chapterIdFor('DENTAL', 'Dental caries')).toBe('mouth');
    expect(chapterIdFor('VITALS', 'Low haemoglobin')).toBe('blood');
    expect(chapterIdFor('EYE', '')).toBe('eyes');
    expect(chapterIdFor('UNKNOWN', '')).toBeNull();
  });

  test('carries picks, 30-day access, guide and story into the bundle', () => {
    const b = toBundle(child, report, null, library);
    expect(b.atlas?.practices[0]?.id).toBe('brush-2-2');
    expect(b.access).toEqual({ full: true, until: 1_900_000_000_000, days: 30 });
    const dental = b.organs.find((o) => o.items.some((i) => i.finding === 'Dental caries'));
    expect(dental?.guide?.chapterId).toBe('mouth');
    expect(dental?.story?.id).toBe('story-teeth');
  });

  test('without the library, nothing is unlocked', () => {
    const b = toBundle(child, report, null);
    expect(b.atlas).toBeNull();
    expect(b.access.full).toBe(false);
  });
});
