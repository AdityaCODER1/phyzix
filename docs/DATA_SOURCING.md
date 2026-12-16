# Phyzix PYQ Data Sourcing & Import Guide

Phyzix is 100% local-first and serves static PYQ packs directly from `public/data/` on GitHub Pages while also supporting instant on-device uploads inside the mobile PWA.

## 1. Sync Open-Source NEET Physics PYQs (`npm run sync:neet`)

Run the bundled Node 20 CLI script from the repository root:

```bash
# Pull up to 150 deduplicated NEET Physics MCQs from Hugging Face Datasets Server
npm run sync:neet

# Customize question count
npm run sync:neet -- --limit 300

# Or ingest a local NEET JSON dataset directly
npm run sync:neet -- --input ./my-neet-physics.json
```

The script automatically:
1. Filters to **Physics** MCQs with valid 4-option choices and answer keys.
2. Maps chapter tags onto Phyzix's canonical 29-chapter NCERT Class 11 & 12 catalog (`src/data/physicsCatalog.ts`).
3. Normalizes LaTeX delimiters (`\[...\]` → `$$...$$`, `\(...\)` → `$...$`).
4. Deduplicates questions via SHA-256 stem hashing.
5. Writes `public/data/neet-physics.json` and registers it in `public/data/manifest.json` so GitHub Pages serves it automatically on next push.

---

## 2. Bulk-Adding JEE Main & JEE Advanced PYQ Packs

### Option A: Upload Directly on Mobile (Recommended)
1. Open Phyzix → **Library** tab → **Open Import Center** → **JSON / CSV**.
2. Tap **Download Sample JEE JSON Template** to view the supported schema.
3. Upload any `.json` or `.csv` file. Phyzix auto-maps common columns (`question`/`stem`, `options` or `A`/`B`/`C`/`D`, `answer`, `chapter`, `year`, `exam`), skips duplicates, and persists questions straight into local IndexedDB.

### Option B: Bundle Static Packs into GitHub Pages
Drop your JSON array file (e.g., `public/data/jee-main-2024.json`) and append an entry in `public/data/manifest.json`:

```json
{
  "id": "jee-main-2024",
  "title": "JEE Main 2024 Physics",
  "description": "Custom static JEE Main Physics PYQ pack.",
  "file": "jee-main-2024.json",
  "questionCount": 120
}
```

Push to `main`, and GitHub Actions automatically bundles and deploys the pack with full offline Service Worker caching.

---

## 3. Scan PYQ Screenshots with Gemini Vision OCR

1. Save your Gemini API key in **Library → Gemini API Settings**.
2. Open **Import Center → Photo**.
3. Pick one or more phone screenshots of JEE/NEET problems (including circuit, ray, or mechanics diagrams).
4. Phyzix compresses the image on-device (`<= 1600px`, `<= 450 KB`), extracts LaTeX stem, options, numerical answer, chapter, and diagram detection, and lets you review before saving.

## 4. Import Scanned PYQ PDFs Directly (multiple questions per page)

1. Save your Gemini API key in **Library → Gemini API Settings** (Phyzix prompts you if it's missing).
2. Open **Import Center → PDF** (the default tab), choose the default **Exam**, optionally pin a **Chapter** (otherwise each question is auto-mapped to its NCERT chapter) and an optional **page range** such as `1-5, 8`.
3. Tap **Choose PYQ PDF(s)** and pick one or more PDFs — scans or photos-in-PDF with several questions per page (1- or 2-column layouts) work.
4. Phyzix renders each page on-device (~1850 px), sends it to Gemini Vision, and **streams every question straight into your local bank** page by page:
   - LaTeX stems, options (`(1)–(4)` → A–D) or numerical answers, chapter/subtopic, year/shift when printed.
   - **Figures are cropped per question** (≤ 1200 px, ≤ 250 KB JPEG) and stored in IndexedDB.
   - **Answer keys** printed on the page or in a trailing key table are matched to questions by number.
   - Duplicates (same stem fingerprint as your bank or an earlier page) are skipped.
5. **Stop** at any time — everything imported so far is kept.

The **Photo** tab has the same *Direct Import* mode (on by default) for single screenshots that contain several PYQs; switch it off to review one scanned question as a draft first.

> pdf.js and its worker are loaded lazily only when you import a PDF, and cached by the service worker for offline re-use.

---

## 5. Automatic Subtopic Categorization

Every imported question (from PDFs, Photo OCR, JSON/CSV columns like `subtopic`/`sub_topic`/`section`/`category`, or AI-generated tests) is automatically mapped onto Phyzix's canonical preset subtopics for its chapter so it immediately appears under the subtopic filter chips in **Solve**:

- **Section-Consensus Clustering:** Similarly named imported sections within a chapter (for example, `"Section 2: Block on Block Friction"` and `"Static & Kinetic Friction"`) are clustered together and mapped consistently using both label similarity/physics aliases and aggregated question-stem evidence.
- **Already-Imported Banks:** Existing local IndexedDB questions and restored JSON backups with non-preset subtopics are upgraded automatically on load (preserving the original imported label in `originalSubtopic` for search), and you can re-verify anytime via **Library → Re-categorize Subtopics**.
