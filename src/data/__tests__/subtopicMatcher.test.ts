import { describe, expect, it } from 'vitest';
import { CHAPTER_BY_ID, PHYSICS_CHAPTERS } from '../physicsCatalog';
import {
  autocategorizeImportedSubtopics,
  buildPresetSubtopicsPromptBlock,
  isGenericSubtopicLabel,
  isPresetSubtopic,
  matchSubtopic,
  normalizeBankSubtopics,
  SUBTOPIC_ALIASES,
} from '../subtopicMatcher';
import type { PhysicsQuestion } from '../../types/models';

function makeQuestion(partial: Partial<PhysicsQuestion> & Pick<PhysicsQuestion, 'id' | 'chapterId' | 'stemMarkdown'>): PhysicsQuestion {
  return {
    exam: 'JEE_MAIN',
    format: 'mcq',
    difficulty: 'medium',
    options: [
      { key: 'A', markdown: '1' },
      { key: 'B', markdown: '2' },
    ],
    correctOption: 'A',
    createdAt: '2026-12-16T00:00:00Z',
    ...partial,
  };
}

describe('SUBTOPIC_ALIASES taxonomy integrity', () => {
  it('covers every chapter and every preset subtopic in PHYSICS_CHAPTERS with zero dangling keys', () => {
    for (const chapter of PHYSICS_CHAPTERS) {
      const chapterAliases = SUBTOPIC_ALIASES[chapter.id];
      expect(chapterAliases, `Missing alias map for chapter ${chapter.id}`).toBeDefined();
      const aliasKeys = Object.keys(chapterAliases);
      expect(aliasKeys.sort()).toEqual([...chapter.subtopics].sort());
      for (const st of chapter.subtopics) {
        expect(chapterAliases[st].length, `Empty aliases for ${chapter.id} / ${st}`).toBeGreaterThan(2);
      }
    }
    expect(Object.keys(SUBTOPIC_ALIASES).sort()).toEqual(
      PHYSICS_CHAPTERS.map((c) => c.id).sort(),
    );
  });
});

describe('matchSubtopic (single-question deterministic matcher)', () => {
  it('handles exact matches, section prefixes, British/American spellings, and typos', () => {
    expect(
      matchSubtopic('laws-of-motion', 'Friction & Inclined Planes'),
    ).toMatchObject({
      subtopic: 'Friction & Inclined Planes',
      confidence: 'exact',
      changed: false,
    });

    expect(
      matchSubtopic('current-electricity', 'Section 3: Metre Bridge & Potentiometer'),
    ).toMatchObject({
      subtopic: 'Wheatstone Bridge, Meter Bridge & Potentiometer',
      changed: true,
      originalSubtopic: 'Section 3: Metre Bridge & Potentiometer',
    });

    expect(
      matchSubtopic('rotational-motion', 'Topic 1 - Center of Mass'),
    ).toMatchObject({
      subtopic: 'Centre of Mass & Linear Momentum',
      changed: true,
    });

    expect(
      matchSubtopic('wave-optics', 'Polarisation and Brewster Angle'),
    ).toMatchObject({
      subtopic: 'Polarization, Malus Law & Brewster Angle',
    });

    expect(
      matchSubtopic('magnetism-matter', 'Hysterisis Loop'),
    ).toMatchObject({
      subtopic: 'Curie Law & Hysteresis Loop',
    });

    expect(
      matchSubtopic('dual-nature', 'Photoelectirc Effect'),
    ).toMatchObject({
      subtopic: 'Photoelectric Effect & Einstein Equation',
    });
  });

  it('maps coaching & textbook terminology across Class 11 and Class 12 chapters', () => {
    expect(matchSubtopic('laws-of-motion', 'Atwood Machine & Pulleys').subtopic).toBe(
      'Pulley & Constraint Relations',
    );
    expect(matchSubtopic('laws-of-motion', 'Elevator / Lift Problems').subtopic).toBe(
      'Pseudo Forces & Non-Inertial Frames',
    );
    expect(matchSubtopic('laws-of-motion', 'Banking of Roads & Conical Pendulum').subtopic).toBe(
      'Circular Dynamics & Banking',
    );
    expect(matchSubtopic('units-measurements', 'Error Analysis').subtopic).toBe(
      'Absolute, Relative & Percentage Error',
    );
    expect(matchSubtopic('electrostatic-potential-capacitance', 'Dielectric Slab Insertion').subtopic).toBe(
      'Dielectrics (Battery Connected vs Disconnected)',
    );
    expect(matchSubtopic('wave-optics', 'YDSE Fringe Shift').subtopic).toBe(
      'Young Double Slit Experiment (YDSE) & Thin Slab Shift',
    );
    expect(matchSubtopic('semiconductors', 'Digital Electronics & Logic Gates').subtopic).toBe(
      'Boolean Algebra & Logic Gates (AND, OR, NOT, NAND, NOR, XOR)',
    );
    expect(matchSubtopic('nuclei', 'Alpha & Beta Decay Half Life').subtopic).toBe(
      'Radioactive Decay Law, Half-Life & Activity',
    );
  });

  it('treats generic section labels and chapter-echo labels as generic and classifies via stem', () => {
    expect(isGenericSubtopicLabel('Miscellaneous', 'laws-of-motion')).toBe(true);
    expect(isGenericSubtopicLabel('Section A', 'laws-of-motion')).toBe(true);
    expect(isGenericSubtopicLabel('Laws of Motion', 'laws-of-motion')).toBe(true);
    expect(isGenericSubtopicLabel('Atwood Machine', 'laws-of-motion')).toBe(false);

    const res = matchSubtopic(
      'laws-of-motion',
      'Miscellaneous',
      'A person stands on a weighing machine inside an elevator accelerating upward at $2\\text{ m/s}^2$. Find apparent weight.',
    );
    expect(res.subtopic).toBe('Pseudo Forces & Non-Inertial Frames');
    expect(res.originalSubtopic).toBeUndefined();
  });
});

describe('autocategorizeImportedSubtopics (batch section-consensus clustering)', () => {
  it('clusters similarly named imported sections and pools stem evidence consistently', () => {
    const imported: PhysicsQuestion[] = [
      makeQuestion({
        id: 'q1',
        chapterId: 'laws-of-motion',
        subtopic: 'Section 2: Block on Block Friction',
        stemMarkdown: 'A 2 kg block rests over a 5 kg block with coefficient of friction $\\mu = 0.2$.',
      }),
      makeQuestion({
        id: 'q2',
        chapterId: 'laws-of-motion',
        subtopic: 'Block-on-Block Friction',
        stemMarkdown: 'Find the maximum horizontal force so both blocks move together without slipping.',
      }),
      makeQuestion({
        id: 'q3',
        chapterId: 'laws-of-motion',
        subtopic: 'Section 1: Two-Body Connected Systems',
        stemMarkdown: 'Two masses 4 kg and 6 kg hang over a frictionless Atwood pulley. Find tension.',
      }),
      makeQuestion({
        id: 'q4',
        chapterId: 'laws-of-motion',
        subtopic: 'Two Body Connected Systems',
        stemMarkdown: 'A movable pulley connects blocks on a table using a light inextensible string constraint.',
      }),
      makeQuestion({
        id: 'q5',
        chapterId: 'laws-of-motion',
        subtopic: 'Two-Body Connected Systems',
        // Stem itself is brief, but inherits consensus from its similarly-named section cluster!
        stemMarkdown: 'Find the ratio of accelerations $a_1 / a_2$ of the two bodies.',
      }),
      makeQuestion({
        id: 'q6',
        chapterId: 'laws-of-motion',
        subtopic: 'Mixed PYQs',
        stemMarkdown: 'A car negotiates a banked road of angle $30^\\circ$ at maximum safe speed.',
      }),
    ];

    const result = autocategorizeImportedSubtopics(imported, {
      preserveExistingExact: false,
    });

    expect(result.questions[0].subtopic).toBe('Friction & Inclined Planes');
    expect(result.questions[1].subtopic).toBe('Friction & Inclined Planes');
    expect(result.questions[0].originalSubtopic).toBe('Section 2: Block on Block Friction');

    // All three questions in the "Two-Body Connected Systems" cluster map consistently to Pulley & Constraint Relations
    expect(result.questions[2].subtopic).toBe('Pulley & Constraint Relations');
    expect(result.questions[3].subtopic).toBe('Pulley & Constraint Relations');
    expect(result.questions[4].subtopic).toBe('Pulley & Constraint Relations');

    // Generic "Mixed PYQs" question classified individually from its stem
    expect(result.questions[5].subtopic).toBe('Circular Dynamics & Banking');

    // Every single output question is guaranteed to belong to its chapter's preset subtopics
    for (const q of result.questions) {
      expect(isPresetSubtopic(q.chapterId, q.subtopic)).toBe(true);
    }

    expect(result.mappings.length).toBeGreaterThanOrEqual(2);
    expect(result.recategorizedCount).toBe(6);
  });

  it('normalizes an existing bank idempotently (zero changes on second pass)', () => {
    const existing: PhysicsQuestion[] = [
      makeQuestion({
        id: 'old-1',
        chapterId: 'current-electricity',
        subtopic: 'Kirchhoffs Loop Rule',
        stemMarkdown: 'Find current through the $5\\,\\Omega$ resistor in the bridge network.',
      }),
      makeQuestion({
        id: 'old-2',
        chapterId: 'current-electricity',
        subtopic: 'Cells, Internal Resistance & Maximum Power',
        stemMarkdown: 'A cell of emf 12 V and internal resistance 1 ohm delivers maximum power.',
      }),
    ];

    const firstPass = normalizeBankSubtopics(existing);
    expect(firstPass.changedQuestions).toHaveLength(1);
    expect(firstPass.changedQuestions[0].id).toBe('old-1');
    expect(firstPass.changedQuestions[0].subtopic).toBe(
      'Resistor Networks, Symmetry & Kirchhoff Laws',
    );
    expect(firstPass.changedQuestions[0].originalSubtopic).toBe('Kirchhoffs Loop Rule');
    expect(firstPass.allQuestions[1].subtopic).toBe(
      'Cells, Internal Resistance & Maximum Power',
    );

    const secondPass = normalizeBankSubtopics(firstPass.allQuestions);
    expect(secondPass.changedQuestions).toHaveLength(0);
    expect(secondPass.recategorizedCount).toBe(0);
  });

  it('builds compact single-chapter and full-catalog preset subtopic prompt blocks', () => {
    const pinned = buildPresetSubtopicsPromptBlock('laws-of-motion');
    expect(pinned).toContain('laws-of-motion');
    for (const st of CHAPTER_BY_ID['laws-of-motion'].subtopics) {
      expect(pinned).toContain(st);
    }

    const full = buildPresetSubtopicsPromptBlock();
    expect(full).toContain('units-measurements');
    expect(full).toContain('semiconductors');
  });
});
