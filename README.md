# VoxRead — Intelligent Assistive Reading & Auditory Study Companion

**VoxRead** is a client-side assistive reading, cross-lingual study, and Text-to-Speech (TTS) web application built for **Campus Accessibility & Inclusion (Problem Statement 37)**. It transforms unstructured campus PDFs, exam timetables, STEM formulas, and multilingual notices into structured, synchronized audio—running entirely in the browser with zero backend servers or paid APIs.

---

## Key Features

### 1. Campus-First Speech Normalization & Ingestion
* **Multi-Format Local Parsing:** Extracts clean text directly in the browser from `.pdf` (`pdfjs-dist`), `.docx` (`mammoth`), `.txt`, `.md`, and `?text=...` URL query links—keeping student documents private on-device.
* **Smart Table-to-Speech:** Converts pipe- and tab-delimited exam schedules into structured row-by-row sentences paired with column headers (e.g., *"Row 1: Subject CS301, Date December 14, Room 302"*).
* **STEM, Code & PDF Noise Filter:** Expands academic acronyms (`COE`, `CGPA`, `w.e.f.`), speaks math notation (`O(n^2)` $\rightarrow$ *"Big O of n squared"*), skips bracketed citations (`[12, 14]`), and deduplicates repeating PDF page headers/footers.
* **Zero-Drift Span Alignment:** Keeps on-screen text unmodified while expanding abbreviations in the spoken stream so word highlighting stays synchronized.

### 2. Hybrid Zero-Server Text-to-Speech Engine
* **Tier 1 — Instant Browser/OS Natural Voices:** Uses `window.speechSynthesis` with automatic ranking for `"Natural"` and `"Online"` system voices (`en-IN`, `en-US`, `hi-IN`, `kn-IN`, `ta-IN`, `te-IN`, `es-ES`, etc.) for immediate playback with 0 MB downloads.
* **Tier 2 — On-Demand Piper VITS WASM:** Supports lightweight neural voices running locally via WebAssembly (`onnxruntime-web`) cached in IndexedDB with automatic worker memory recycling.
* **Auditory Skim Mode:** Toggle between **Full Read**, **Headings Only**, and **Topic Sentences** so blind and dyslexic students can survey a multi-page syllabus in seconds.
* **Offline Audio Export:** Synthesize `.wav` audio files directly in the browser or capture tab audio for native OS voices.

### 3. Cross-Lingual Study Suite (Translate, Summarize & Ask Doubts)
* **Any-Language Document & Summary Translator:** Translate uploaded PDFs or generated summaries across English, Telugu, Tamil, Hindi, Kannada, Spanish, French, and German using Chrome's built-in `Translator` API with a universal keyless fallback—automatically binding the target-language voice.
* **3-Mode Summarizer + Read Aloud:** Generates **Quick TL;DR**, **Key Bullet Points**, or **Detailed Brief** summaries using Chrome's on-device `Summarizer` API or a multilingual TF-IDF extractive engine, complete with synchronized read-aloud playback.
* **Interactive "Ask Doubts" Chat Drawer:** Grounded BM25 retrieval over document paragraphs with `Chrome LanguageModel` / optional free LLM / extractive Q&A fallback, voice input, and **Listen to Answer** playback.

### 4. Dual-Modal Visual & Dyslexia Accessibility
* **Synchronized Karaoke Highlighting & Waveform:** Word- and sentence-level highlighting with click-to-jump navigation and a live Web Audio frequency visualizer.
* **Dyslexia Screen Mask (Reading Ruler):** Dims surrounding text with an active-line spotlight band to reduce visual crowding.
* **Bionic Reading & 4 WCAG Themes:** Fixation-bolded typography alongside **Clean Light**, **Warm Cream**, **Dark Slate**, and **High-Contrast Yellow-on-Black** themes—all updating live during playback.
* **Listen & Flag Study Bookmarks:** Press `B` during playback to tag important moments (`Exam Important`, `Formula`, `Deadline`) and replay only flagged highlights, backed by a **Saved Reading Library** (`localStorage` + optional Supabase sync).

---

## Tech Stack

* **Frontend:** React, Vite, Tailwind CSS, Lucide React
* **Document & Language Processing:** `pdfjs-dist`, `mammoth`, Unicode Script Detector, Custom NLP Speech Normalizer
* **Speech & AI:** Web Speech API (`window.speechSynthesis`), Piper VITS WASM (`onnxruntime-web`), Chrome Built-in AI (`Translator`, `Summarizer`, `LanguageModel`), BM25 Grounded Retrieval
* **Persistence & Hosting:** `localStorage` (default), Optional Supabase Sync, Static Vercel Deployment

---

## Getting Started

### Prerequisites
* Node.js 18+ and npm
* Recommended browsers for free built-in Natural/Neural voices: **Microsoft Edge** or **Google Chrome**

### Local Installation
```bash
git clone [https://github.com/](https://github.com/)<YOUR-GITHUB-USERNAME>/VoxRead.git
cd VoxRead
npm install
npm run dev
