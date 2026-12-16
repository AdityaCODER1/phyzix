#!/usr/bin/env node
/**
 * Phyzix NEET Physics PYQ Sync CLI (`npm run sync:neet`)
 *
 * Pulls public open-source NEET Physics MCQs from Hugging Face Datasets Server
 * and/or ingests local JSON/CSV datasets (`--input path/to/file.json`),
 * maps chapter tags onto Phyzix's NCERT Class 11 & 12 taxonomy,
 * normalizes LaTeX delimiters, deduplicates by SHA-256 stem hash,
 * and writes `public/data/neet-physics.json` + updates `public/data/manifest.json`.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const DATA_DIR = path.resolve(process.cwd(), 'public/data');
const OUT_FILE = path.join(DATA_DIR, 'neet-physics.json');
const MANIFEST_FILE = path.join(DATA_DIR, 'manifest.json');

const CHAPTER_KEYWORDS = [
  ['units-measurements', ['units', 'measurement', 'dimension', 'vernier', 'screw gauge', 'significant figure', 'percentage error']],
  ['motion-straight-line', ['straight line', '1d motion', 'free fall', 'uniform acceleration', 'rectilinear', 'kinematics']],
  ['motion-plane', ['motion in a plane', 'projectile', 'vector', 'river boat', 'centripetal']],
  ['laws-of-motion', ['laws of motion', 'newton', 'pulley', 'friction', 'incline', 'banking', 'pseudo force', 'tension']],
  ['work-energy-power', ['work', 'energy', 'power', 'collision', 'spring', 'vertical circle']],
  ['rotational-motion', ['rotational', 'moment of inertia', 'torque', 'angular momentum', 'rolling', 'centre of mass', 'center of mass']],
  ['gravitation', ['gravitation', 'kepler', 'escape velocity', 'orbital velocity', 'satellite']],
  ['mechanical-properties-solids', ['elasticity', 'young modulus', 'bulk modulus', 'stress', 'strain', 'poisson']],
  ['mechanical-properties-fluids', ['fluid', 'buoyancy', 'bernoulli', 'viscosity', 'stokes', 'surface tension', 'capillary', 'soap bubble']],
  ['thermal-properties-matter', ['thermal expansion', 'calorimetry', 'latent heat', 'conduction', 'stefan', 'wien', 'newton cooling', 'radiation']],
  ['thermodynamics', ['thermodynamics', 'carnot', 'adiabatic', 'isothermal', 'isobaric', 'isochoric', 'heat engine', 'first law']],
  ['kinetic-theory', ['kinetic theory', 'rms speed', 'degrees of freedom', 'mean free path', 'ideal gas', 'equipartition']],
  ['oscillations', ['oscillation', 'shm', 'simple harmonic', 'pendulum', 'spring block']],
  ['waves', ['wave', 'sound', 'organ pipe', 'beats', 'doppler', 'sonometer', 'standing wave']],
  ['electric-charges-fields', ['coulomb', 'electric field', 'gauss law', 'electric flux', 'electric dipole', 'electrostatics']],
  ['electrostatic-potential-capacitance', ['capacitor', 'capacitance', 'dielectric', 'equipotential', 'electrostatic potential']],
  ['current-electricity', ['current electricity', 'kirchhoff', 'wheatstone', 'meter bridge', 'potentiometer', 'resistor', 'drift velocity', 'ohm']],
  ['moving-charges-magnetism', ['biot-savart', 'ampere', 'lorentz', 'solenoid', 'cyclotron', 'magnetic force', 'moving charges']],
  ['magnetism-matter', ['bar magnet', 'diamagnetic', 'paramagnetic', 'ferromagnetic', 'susceptibility', 'curie', 'hysteresis']],
  ['electromagnetic-induction', ['faraday', 'lenz', 'motional emf', 'inductance', 'inductor', 'electromagnetic induction']],
  ['alternating-current', ['alternating current', 'lcr', 'impedance', 'reactance', 'power factor', 'transformer']],
  ['electromagnetic-waves', ['electromagnetic wave', 'displacement current', 'poynting', 'radiation pressure']],
  ['ray-optics', ['ray optics', 'mirror', 'lens', 'refraction', 'total internal reflection', 'prism', 'microscope', 'telescope']],
  ['wave-optics', ['wave optics', 'ydse', 'young double slit', 'interference', 'diffraction', 'polarization', 'brewster', 'malus']],
  ['dual-nature', ['photoelectric', 'work function', 'stopping potential', 'de broglie', 'photon']],
  ['atoms', ['bohr', 'hydrogen spectrum', 'lyman', 'balmer', 'rutherford', 'rydberg']],
  ['nuclei', ['nuclear', 'binding energy', 'mass defect', 'fission', 'fusion', 'half-life', 'radioactive']],
  ['semiconductors', ['semiconductor', 'diode', 'p-n junction', 'rectifier', 'zener', 'logic gate', 'nand', 'nor', 'transistor']],
  ['experimental-physics', ['spherometer', 'travelling microscope', 'parallax']],
];

function matchChapter(rawChapter, stem) {
  const hayChapter = String(rawChapter || '').toLowerCase();
  const hayStem = String(stem || '').toLowerCase();

  let bestId = 'laws-of-motion';
  let bestScore = 0;

  for (const [chapterId, keywords] of CHAPTER_KEYWORDS) {
    let score = 0;
    for (const kw of keywords) {
      if (hayChapter.includes(kw)) score += 3;
      if (hayStem.includes(kw)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestId = chapterId;
    }
  }
  return bestId;
}

function normalizeLatex(text) {
  return String(text || '')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, inner) => `$$${inner.trim()}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, inner) => `$${inner.trim()}$`)
    .replace(/\r\n/g, '\n')
    .trim();
}

function stemHash(stem) {
  const canonical = stem
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 180);
  return crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 16);
}

function parseOptionBlock(userPrompt) {
  const cleaned = userPrompt
    .replace(/^\[NEET PYQ\s*\|\s*Physics\]\s*/i, '')
    .trim();
  const optRegex = /\(A\)\s*([\s\S]*?)\n\(B\)\s*([\s\S]*?)\n\(C\)\s*([\s\S]*?)\n\(D\)\s*([\s\S]*)$/i;
  const match = cleaned.match(optRegex);
  if (!match) return null;

  const stem = cleaned.slice(0, match.index).trim();
  const options = ['A', 'B', 'C', 'D'].map((key, idx) => ({
    key,
    markdown: normalizeLatex(
      match[idx + 1]
        .replace(new RegExp(`\\s+${key}\\s*\\$?$`), '')
        .trim(),
    ),
  }));

  if (!stem || options.some((o) => !o.markdown)) return null;
  return { stem: normalizeLatex(stem), options };
}

function extractYear(rawChapter, rawYear) {
  const combined = `${rawYear || ''} ${rawChapter || ''}`;
  const m = combined.match(/\b(19\d{2}|20[0-2]\d)\b/);
  return m ? Number(m[1]) : undefined;
}

async function fetchFromHuggingFace(limit) {
  const collected = [];
  const pageSize = 100;
  let offset = 0;

  // Query public NEET dataset filtered to Physics MCQs
  while (collected.length < limit && offset < 2500) {
    const url =
      `https://datasets-server.huggingface.co/search` +
      `?dataset=catchshubham/neet-dataset&config=default&split=train` +
      `&query=${encodeURIComponent('NEET PYQ Physics')}` +
      `&offset=${offset}&length=${pageSize}`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Hugging Face API HTTP ${response.status}`);
    }
    const payload = await response.json();
    const rows = payload.rows || [];
    if (rows.length === 0) break;

    for (const item of rows) {
      const row = item.row || {};
      const meta = row.metadata || {};
      if (
        String(meta.subject || '').toLowerCase() !== 'physics' ||
        meta.type !== 'neet_mcq'
      ) {
        continue;
      }
      const userMsg = (row.messages || []).find((m) => m.role === 'user');
      if (!userMsg || typeof userMsg.content !== 'string') continue;
      const parsed = parseOptionBlock(userMsg.content);
      if (!parsed) continue;

      const ans = String(meta.correct_answer || '').trim().toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(ans)) continue;

      const chapterId = matchChapter(meta.chapter, parsed.stem);
      const rawSubtopic =
        typeof meta.subtopic === 'string' && meta.subtopic.trim()
          ? meta.subtopic.trim()
          : typeof meta.topic === 'string' && meta.topic.trim()
            ? meta.topic.trim()
            : undefined;
      collected.push({
        id: `neet-hf-${stemHash(parsed.stem)}`,
        exam: 'NEET',
        year: extractYear(meta.chapter, meta.year),
        chapterId,
        ...(rawSubtopic ? { subtopic: rawSubtopic } : {}),
        format: 'mcq',
        difficulty: ['easy', 'medium', 'hard'].includes(
          String(meta.difficulty || '').toLowerCase(),
        )
          ? String(meta.difficulty).toLowerCase()
          : 'medium',
        stemMarkdown: parsed.stem,
        options: parsed.options,
        correctOption: ans,
        createdAt: new Date().toISOString(),
        sourcePack: 'neet-physics',
      });

      if (collected.length >= limit) break;
    }

    offset += pageSize;
  }

  return collected;
}

function ingestLocalFile(filePath) {
  const abs = path.resolve(process.cwd(), filePath);
  const raw = fs.readFileSync(abs, 'utf8');
  const parsed = JSON.parse(raw);
  const list = Array.isArray(parsed) ? parsed : parsed.questions || [];
  return list
    .map((entry) => {
      const stem = normalizeLatex(entry.stemMarkdown || entry.question || entry.stem);
      if (!stem) return null;
      const options = Array.isArray(entry.options)
        ? entry.options.slice(0, 4).map((opt, idx) => ({
            key: ['A', 'B', 'C', 'D'][idx],
            markdown: normalizeLatex(typeof opt === 'string' ? opt : opt.markdown || opt.text),
          }))
        : ['A', 'B', 'C', 'D']
            .filter((k) => entry[k])
            .map((k) => ({ key: k, markdown: normalizeLatex(entry[k]) }));

      if (options.length < 2) return null;
      const ans = String(entry.correctOption || entry.answer || '').trim().toUpperCase();
      const rawSubtopic =
        typeof entry.subtopic === 'string' && entry.subtopic.trim()
          ? entry.subtopic.trim()
          : typeof entry.section === 'string' && entry.section.trim()
            ? entry.section.trim()
            : undefined;
      return {
        id: entry.id || `neet-local-${stemHash(stem)}`,
        exam: entry.exam || 'NEET',
        year: Number(entry.year) || undefined,
        chapterId: matchChapter(entry.chapterId || entry.chapter || rawSubtopic, stem),
        ...(rawSubtopic ? { subtopic: rawSubtopic } : {}),
        format: 'mcq',
        difficulty: entry.difficulty || 'medium',
        stemMarkdown: stem,
        options,
        correctOption: ['A', 'B', 'C', 'D'].includes(ans) ? ans : undefined,
        createdAt: new Date().toISOString(),
        sourcePack: 'neet-physics',
      };
    })
    .filter(Boolean);
}

function updateManifest(count) {
  let manifest = { version: 1, updatedAt: new Date().toISOString(), packs: [] };
  if (fs.existsSync(MANIFEST_FILE)) {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));
  }
  const others = (manifest.packs || []).filter((p) => p.id !== 'neet-physics');
  others.push({
    id: 'neet-physics',
    title: 'NEET Physics PYQ Bank (Synced)',
    description: `${count} deduplicated NEET Physics MCQs mapped to NCERT Class 11 & 12 chapters.`,
    file: 'neet-physics.json',
    questionCount: count,
  });
  manifest.updatedAt = new Date().toISOString();
  manifest.packs = others;
  fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n');
}

async function main() {
  const args = process.argv.slice(2);
  const inputIdx = args.indexOf('--input');
  const limitIdx = args.indexOf('--limit');
  const limit = limitIdx >= 0 ? Math.max(10, Number(args[limitIdx + 1]) || 150) : 150;

  let items = [];
  if (inputIdx >= 0 && args[inputIdx + 1]) {
    console.log(`Ingesting local file: ${args[inputIdx + 1]}`);
    items = ingestLocalFile(args[inputIdx + 1]);
  } else {
    console.log(`Fetching up to ${limit} NEET Physics PYQs from Hugging Face...`);
    items = await fetchFromHuggingFace(limit);
  }

  // Deduplicate by stem SHA-256 hash
  const deduped = [];
  const seen = new Set();
  for (const item of items) {
    const hash = stemHash(item.stemMarkdown);
    if (seen.has(hash)) continue;
    seen.add(hash);
    deduped.push(item);
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(deduped, null, 2) + '\n');
  updateManifest(deduped.length);
  console.log(`Saved ${deduped.length} deduplicated NEET Physics questions to ${OUT_FILE}`);
}

main().catch((error) => {
  console.error('[sync:neet] Failed:', error.message);
  process.exitCode = 1;
});
