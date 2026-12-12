# Phyzix — JEE & NEET Physics PYQ Solver & Custom Test PWA

**Phyzix** is a local-first, Android Chrome installable Progressive Web App (PWA) crafted with an iOS-inspired pure OLED dark interface (`#000000`), offline KaTeX math rendering, IndexedDB storage, multimodal Gemini Physics solving, automated OLED Free Body Diagram (FBD) generation, and an NTA-style CBT Custom Test engine.

## Features

- **Complete NCERT Class 11 & 12 Physics Taxonomy:** 29 chapters and 120+ granular exam subtopics with deterministic chapter auto-matching for imported JEE/NEET banks.
- **Local-First IndexedDB Persistence (`phyzix-db-v1`):** Questions, attempt history, Doubts/Review/Concept notes, cached Gemini solutions, uploaded screenshots, and generated FBD images persist locally on-device with fast JSON export/restore backups.
- **Multimodal Gemini Solver & Diagram Studio (BYOK):**
  - Default Solver & Vision Model: `gemini-4-hydrogen` (presets include `gemini-4-neon`, `gemini-3.8-flash`, `gemini-4-carbon`, `gemini-3.5-flash-lite`, plus **Custom Model ID**).
  - Default Fast Utility Model: `gemini-3.8-flash` (for 1-tap Concept Note distillation).
  - Default Diagram Image Model: `gemini-nano-banana-3` (presets include `gemini-nano-banana-2.1`, `gemini-3-pro-image`, `gemini-3.1-flash-lite-image`, plus **Custom Image Model ID**).
  - Automatic graceful fallback to sanitized inline dark-mode SVG diagrams whenever AI image generation is unavailable or when `Instant Vector SVG` mode is selected.
- **Custom Test Builder & Gemini AI Test Generator:**
  - Build timed tests from your local PYQ bank (`+4/-1` or `+1/0`, chapter/exam/pool filters) or generate fresh JEE/NEET questions across chosen chapters and cognitive skills (`Conceptual`, `Calculation`, `Application`, `Diagram / FBD / Graph`, `Formula Traps`).
  - Full NTA-style CBT runner with countdown timer, color-coded Question Palette, chapter-wise accuracy analytics, and 1-click solution review.
- **Doubts, Review Queue & Concepts Notebook:** Save questions with notes, mark doubts resolved, distill LaTeX flashcards, and launch a 1-tap drill test directly from your saved items.
- **Android Chrome Installable PWA + GitHub Pages CI/CD:** Relative `./` asset paths, subpath-safe Service Worker, maskable adaptive PNG icons, and automated GitHub Actions deployment.

## Local Development

```bash
npm ci
npm run dev
```

## Testing & Production Build

```bash
npm test
npm run build
```

## Syncing NEET Physics PYQs & Importing JEE Banks

See [docs/DATA_SOURCING.md](./docs/DATA_SOURCING.md) for instructions on running:

```bash
npm run sync:neet
```

and uploading bulk JEE Main / Advanced JSON or CSV files directly inside the app's **Library → Import Center**.
