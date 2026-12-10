# 2. Chronological Prompt & Development Trajectory Log

This log documents the step-by-step prompts, engineering milestones, and architectural iterations used to build and deploy the **Stakeholder–Structure Alignment Analyzer**.

---

## Entry 1: Comprehensive Product Architecture & Phased Implementation Specification
- **Timestamp:** `2026-11-10 10:39 IST`
- **Objective:** Design and build an explainable organizational diagnostic platform (not a generic chatbot) evaluating alignment across Stakeholder Expectations, Organizational Structure (7 dimensions), Capabilities, Governance, Resource Allocation, and Outcomes for **Meta Platforms, Inc.**, **Snap Inc.**, and **Pinterest, Inc.**
- **Key Requirements Specified in Prompt:**
  - 11-step structured product workflow.
  - 10 stakeholder groups classified into **Internal** (Employees, Senior Management, Board of Directors, Shareholders) and **External** (Users, Advertisers, Creators/Publishers, Regulators, Business Partners, Society).
  - 7 organizational structure dimensions: **Hierarchy**, **Centralization**, **Formalization**, **Specialization**, **Delegation & Authority**, **Coordination & Integration**, and **Governance**.
  - Multi-format document ingestion (`PDF`, `DOCX`, `TXT`, `CSV`, `XLSX`, `PPTX`) with OCR fallback, metadata-aware section chunking, and prompt-injection defense.
  - 4-tier evidence classification (`FACT`, `COMPANY_CLAIM`, `THIRD_PARTY_CLAIM`, `INFERENCE`) and separate Evidence Quality scoring.
  - 15 normalized database tables, 10 separate AI system prompts, rule-based weighted scoring engine, stakeholder conflict matrix/network graph, historical comparison module, and 14-section report export (`PDF`, `DOCX`, `CSV`, `XLSX`).
- **Outcome:**
  1. Created [`docs/ARCHITECTURE.md`](../docs/ARCHITECTURE.md) and [`migrations/001_initial_schema.sql`](../migrations/001_initial_schema.sql).
  2. Implemented Phase 1–6 backend modules in `backend/` and modular TypeScript UI views in `frontend/src/`.
  3. Created representative sample datasets in `sample_data/` explicitly labeled as `[Representative Sample Data]` so sample demonstrations are never confused with unverified claims.
  4. Implemented and executed the 13-test automated verification suite in [`tests/test_alignment_analyzer.py`](../tests/test_alignment_analyzer.py).

---

## Entry 2: GitHub Repository & Vercel Cloud Hosting Preparation
- **Timestamp:** `2026-11-10 12:50 IST` — `2026-11-11 19:47 IST`
- **Prompt Summary:** *"We will host it on Vercel. I want you to push it to GitHub first... https://github.com/ManikBodamwad/Alignment_Analyzer"*
- **Engineering Actions Taken:**
  1. Created [`api/index.py`](../api/index.py) and [`vercel.json`](../vercel.json) to expose the FastAPI application as a Vercel Python serverless function.
  2. Updated [`backend/config.py`](../backend/config.py) and [`backend/seed.py`](../backend/seed.py) to detect serverless environments (`VERCEL=1`) and automatically route writable SQLite storage and uploads to `/tmp` when no external PostgreSQL `DATABASE_URL` is configured.
  3. Added idempotent cold-start database initialization middleware in [`backend/main.py`](../backend/main.py).
  4. Initialized Git on branch `main` and pushed the repository to `https://github.com/ManikBodamwad/Alignment_Analyzer.git`.

---

## Entry 3: Diagnosing & Resolving Live Deployment and UI Binding Issues
- **Timestamp:** `2026-11-11 21:49 IST`
- **Prompt Summary:** *"We don't have a working version yet, can you see why it's not working properly?"*
- **Root-Cause Diagnosis & Fixes Applied:**
  1. **Vercel Serverless Static Asset Bundling:** Discovered that Vercel's `@vercel/python` file tracer only bundles `.py` files imported by `api/index.py`, causing `frontend/public/index.html` to be omitted in the serverless container and triggering the bare `<h1>` fallback. Fixed by updating [`frontend/build.mjs`](../frontend/build.mjs) to mirror assets into root `public/` and embed `INDEX_HTML` and `BUNDLE_JS` into [`backend/static_assets.py`](../backend/static_assets.py).
  2. **Lean Serverless Dependencies:** Replaced C-extension vector math with pure-Python cosine similarity in [`backend/services/vector_store.py`](../backend/services/vector_store.py) and slimmed [`requirements.txt`](../requirements.txt) so the serverless deployment stays well under Vercel's 250 MB limit.
  3. **Frontend `<select>` and `<input>` DOM Reconciliation:** Fixed a bug in [`frontend/src/lib/react-lite.ts`](../frontend/src/lib/react-lite.ts) where `<select>` `.value` was assigned before `<option>` children were appended to the DOM node, and added focus/cursor preservation for text inputs.
  4. Committed (`a2ee804`), pushed to GitHub (`main`), and launched the local server on `http://127.0.0.1:8000`.

---

## Entry 4: Academic AI Log Documentation (`AI_Log/`)
- **Timestamp:** `2026-11-11 22:29 IST`
- **Prompt Summary:** *"Make an AI log folder in this; my professor has specifically asked to have an AI log submitted with the assignment, which will be used for the evaluation."*
- **Outcome:** Created the structured `AI_Log/` folder containing methodology, prompt trajectory, debugging/oversight case studies, the 10 system prompts catalog, and empirical test verification logs.

---

## Entry 5: Groq Cloud LLM (`llama-3.3-70b-versatile`) Integration for Live AI Diagnostic Features
- **Timestamp:** `2026-11-11 22:38 IST`
- **Prompt Summary:** *"Add Groq API key for AI features."*
- **Engineering & Security Actions Taken:**
  1. **Secret Protection:** Stored `GROQ_API_KEY` in the gitignored `.env` file (never hardcoded in tracked Git files, preventing GitHub Push Protection secret-scanning blocks) and updated [`backend/config.py`](../backend/config.py) to auto-load `.env` at startup and default `LLM_PROVIDER=groq` and `LLM_MODEL=llama-3.3-70b-versatile`.
  2. **Zero-Dependency Groq Client:** Implemented `_call_groq_chat_completion` and `generate_ai_executive_synthesis` in [`backend/services/llm_provider.py`](../backend/services/llm_provider.py) using Python's standard library `urllib.request` against `https://api.groq.com/openai/v1/chat/completions` with JSON mode (`response_format={"type": "json_object"}`) and automatic JSON repair/fallback.
  3. **Live AI Synthesis & Runtime Configuration Endpoints:** Added `GET/POST /api/analysis/llm-config` and `POST /api/analysis/{assessment_id}/ai-synthesize` in [`backend/routers/analysis.py`](../backend/routers/analysis.py).
  4. **Interactive Frontend Controls:** Added the **Live Groq AI Executive Diagnostic & Evidence Q&A Synthesis** panel in [`frontend/src/components/DashboardView.tsx`](../frontend/src/components/DashboardView.tsx) and the **Groq Cloud LLM Configuration** card in [`frontend/src/components/SettingsView.tsx`](../frontend/src/components/SettingsView.tsx).

---

## Entry 6: Master Development Prompt Execution — Full AI Diagnostic Engine Upgrade & Premium Dark UI Transformation
- **Timestamp:** `2026-11-12 00:00 IST` — `2026-11-12 00:45 IST`
- **Prompt Summary:** *"Execute phase 0 only for now... [Full Master Development Prompt: AI Intelligence Engine Upgrade + Premium UI/UX Transformation]"* followed by progressive human approval to execute subsequent phases.
- **Key Architectural Problems Addressed:**
  1. **Prompt Disconnect:** The original diagnostic engine (`run_full_diagnostic_analysis`) was reliant on heuristic regex rules while the 10 system prompts in `prompts.py` were disconnected from the primary execution pipeline.
  2. **Quotation Hallucination Risk:** Without verbatim source chunk verification, LLMs could invent plausible-sounding citations or page numbers.
  3. **Visual UI Baseline:** The previous UI used standard white/slate backgrounds rather than a premium, dark enterprise SaaS presentation.
- **Engineering Deliverables Implemented:**
  1. **Phase 0 (System Audit & Phased Plan):** Analyzed all 10 diagnostic stages, verified heuristics vs. LLM integration points, and outlined a 7-phase modernization roadmap.
  2. **Phase 1 (Foundation & Provenance Gate):**
     - Authored [`backend/services/evidence_validator.py`](../backend/services/evidence_validator.py) implementing `verify_quotation_in_chunk`, `find_matching_chunk_for_quotation`, and `enforce_company_claim_cap`.
     - Created typed Pydantic v2 schemas in [`backend/schemas.py`](../backend/schemas.py) for all 10 prompt outputs (`LLMEvidenceList`, `LLMExpectationList`, `LLMStructureOutput`, `LLMMappingList`, `LLMAlignmentList`, `LLMRootCauseList`, `LLMConflictList`, `LLMRecommendationList`).
     - Added local vector embedding provider (`sentence-transformers/all-MiniLM-L6-v2`) in [`backend/services/vector_store.py`](../backend/services/vector_store.py) and content-hash disk caching in [`backend/services/llm_provider.py`](../backend/services/llm_provider.py).
     - Defined design tokens and keyframe animations in [`frontend/src/styles/design-system.css`](../frontend/src/styles/design-system.css).
  3. **Phase 2 (Core AI Diagnostic Pipeline):**
     - Connected all diagnostic stages in [`backend/services/analysis_engine.py`](../backend/services/analysis_engine.py) to Groq LLM inference via `call_external_llm_json`:
       - Stage 1: Expectation discovery from document text (`stakeholder_expectation_extraction`).
       - Stage 2 & 4: Evidence extraction and classification (`evidence_classification`) with strict quotation matching against database chunks.
       - Stage 3: Organizational structure unit extraction (`organizational_structure_extraction`).
       - Stage 5: Stakeholder-to-structure mapping (`stakeholder_structure_mapping`).
       - Stage 6: Alignment assessment (`alignment_assessment`).
       - Stage 7: Root-cause diagnosis (`root_cause_analysis`).
       - Stage 8: Stakeholder conflicts (`stakeholder_conflicts`).
       - Stage 9: Structural recommendations (`recommendations`).
       - Stage 10: Executive synthesis (`executive_summary_synthesis`).
     - Enforced strict capping of unverified `COMPANY_CLAIM` records at Partial Alignment ($3.0 / 4.0$).
     - Preserved Python deterministic calculations for all numerical scores ($w_i \cdot s_i$).
  4. **Phase 3 (Signature UI & Dashboard):**
     - Created [`frontend/src/components/EvidenceToInsightFlow.tsx`](../frontend/src/components/EvidenceToInsightFlow.tsx), an interactive 6-stage node-link pipeline diagram with live audit rules and academic guarantees.
     - Upgraded [`frontend/src/components/DashboardView.tsx`](../frontend/src/components/DashboardView.tsx) to dark glassmorphism with glowing radial score gauges and live Groq AI synthesis.
     - Upgraded [`frontend/src/components/MatrixView.tsx`](../frontend/src/components/MatrixView.tsx) with glowing status cells, score math transparency, and a slide-over evidence inspection drawer.
     - Upgraded [`frontend/src/components/StakeholdersView.tsx`](../frontend/src/components/StakeholdersView.tsx) with dark glass cards and interactive weight calibration sliders.
  5. **Phase 5 (Remaining Screens Modernized):**
     - Refactored [`DocumentsView.tsx`](../frontend/src/components/DocumentsView.tsx), [`StructureView.tsx`](../frontend/src/components/StructureView.tsx), [`ConflictsView.tsx`](../frontend/src/components/ConflictsView.tsx), [`RecommendationsView.tsx`](../frontend/src/components/RecommendationsView.tsx), [`ReportView.tsx`](../frontend/src/components/ReportView.tsx), [`ComparisonView.tsx`](../frontend/src/components/ComparisonView.tsx), and [`SettingsView.tsx`](../frontend/src/components/SettingsView.tsx) to match the dark midnight SaaS theme.
  6. **Phase 6 (Verification & Build):**
     - Compiled frontend bundle (170 KB) via `build.mjs` with zero TypeScript errors (`tsc --noEmit`).
     - Executed full test suite: **15 / 15 tests passed** in 9.68s.




---

## Entry 7: Production Vercel Cold-Start & Zero-Readings Debugging
- **Timestamp:** `2026-11-12` — `2026-11-13`
- **Prompt Summary:** *"im getting blan screen, website is deployed... i guess we broke manythings in backend, most of the things are showing 0 readings in all the app"* (with live UI screenshots attached).
- **Root-Cause Diagnosis & Iterative Fixes:**
  1. Verified Vercel CDN static rewrite routing (`__path` forwarding in `vercel.json` + ASGI middleware path recovery in `backend/main.py`) so `/bundle.js` and `/static/bundle.js` served cleanly without 404 HTML fallbacks.
  2. Packaged the complete analyzed SQLite snapshot into `backend/preseeded_database.db.gz` and restored it automatically during serverless `/tmp` cold-start so all metrics, citations, and 7-dimension tables populated on first load (`8b7bd42`).

---

## Entry 8: Apple Light Design System Overhaul & Strict Zero-Emoji Rule
- **Timestamp:** `2026-11-13`
- **Prompt Summary:** *"i dont like the website desgin and overall feel, it feels very basic no mesh background animations at all no other animations as well, colours are off as well. i have copied apple's website design inspiration and colour combination can take inspiration from that and add animations and change the layout, strictly no emojis pls"* (+ Apple `styleguide` JSON palette tokens supplied by user).
- **Engineering & UI Actions Taken:**
  1. Migrated the entire frontend from the dark slate theme to an Apple Light theme (`#ffffff` / `#f5f5f7` surfaces, `#1d1d1f` typography, `#0071e3` accents, `SF Pro Text` / `SF Pro Display`, pill buttons).
  2. Replaced all Unicode emojis with bespoke monochrome/tinted SVG components in `frontend/src/components/icons.tsx` (`7f3a25e`).

---

## Entry 9: Contrast, Alignment, Custom Vector Logo, Motion & Recommendations Polish
- **Timestamp:** `2026-11-13`
- **Prompt Summary:** *"Nice job but there is alot of misalignment in boxes and texts... you have given white text colour on white background so nothing is visible, still no animations i asked for, i cant see the recommendations as there are none on the tab, the conflix matrix representation diagram looks very ugly, we dont have a logo yet can you make one"*
- **Engineering Deliverables:**
  1. Fixed white-on-white contrast defects across cards/buttons, centered misaligned badges, added GPU-composited staggered card reveal & ambient mesh motion (`design-system.css`), created a custom SVG `BrandLogo` mark, rebuilt the conflict visualization into an interactive **Bipartite Stakeholder Tension & Mediation Architecture**, and surfaced `RecommendationsView` (`475a599`).

---

## Entry 10: Faculty-Aligned Theory Weighting Engine & Class Demo Studio
- **Timestamp:** `2026-11-13` — `2026-12-07`
- **Prompt Summary:** *"we need to run a demo while presenting this solution in the class and currently we dont have anything that we demonstrate the flow or the accuracy. our professor wants a scoring logic - the initial (default) weights assigned to different parameters for stakeholders after all the docs are analysed - grounded in theory - with the felixibility to manually change them later"*
- **Engineering Deliverables:**
  1. Built `backend/services/salience_weighting.py` and `backend/services/accuracy_evaluator.py`, adding 10-case gold-standard benchmark verification, active-period quotation grounding & math drift checks, and theory-default stakeholder weights with interactive sliders and reset (`dee6495`).

---

## Entry 11: v2.3.0 Blueprint Refactoring, Genuine Snap Inc. Ingestion & Live Groq Verification
- **Timestamp:** `2026-12-07`
- **User Prompts Sequence:**
  1. *"we have complicted the development, i want you to streamline the process, analyze this new plan and let me know, we might have to change the whole architecture, first give me your assesment dont do any changes for now"* (+ uploaded Prof. Kaushiva v2.3.0 Comprehensive Project Plan PDF).
  2. *"we have data for Meta right and its indexed as well. can you make folder for Snap, i will upload all the documents in that folder related to snap, and we will have some indication where we can mention all the pinterest data is mock data, what do you think"*
  3. *"dropped all the documents in the snap_filing data, lets go ahead, let me know if you dont find AI key (groq), all the live AI features and reasoning capabilities should go through that, as this is free api key let me know if its not performing as we desired"*
- **Architectural & Empirical Deliverables (`283ceb6`):**
  1. Streamlined the web UI from 12 cluttered navigation items down to **6 focused v2.3.0 tabs**: `01 Executive Overview (H1–H5)`, `02 Theory & Rubric (Layer 0)`, `03 Filings & RAG (Layer A)`, `04 Alignment & Confidence (H3)`, `05 Tensions & Actions (H4–H5)`, and `06 Validation & Reports (V1–V6)`.
  2. Implemented Layer 0 in `config/requirement_catalog_v2_3.json` & `backend/services/theory_engine.py`: **20 canonical `REQ-*` items**, `(C, P, U)` ordinal rubric weights $W(s) = (C+P+U)/9$, **Confidence Matrix** (`High/Medium/Low`), **Two-Option Course Reforms** (`Option A` vs. `Option B`), **H1–H5 gates**, **V6 Threshold (`1 -> 2`) sensitivity**, and interactive **V2 Cohen's kappa**.
  3. Built `scripts/ingest_real_snap_filings.py`: indexed **10 genuine Snap FY2025 PDFs (`407` chunks)** into Period #16 while rejecting 2 misplaced Meta PDFs in `data/snap_filings/`, ran live Groq **`openai/gpt-oss-120b` + `openai/gpt-oss-20b`** pipelines across both **Meta Period #15 (`77.5%`, `100%` coverage)** and **Snap Period #16 (`76.0%`, `100%` coverage)**, and added prominent `Mock / Sample Data` badges on **Pinterest**.

---

## Entry 12: Pre-Submission QA, Legacy Weight Cleanup & Zero-Lag DOM Patching
- **Timestamp:** `2026-12-08` — `2026-12-09`
- **User Prompts Sequence:**
  - *"we are going to submit this report to our prof for this project, see if it has any mistakes... can you change the contradictions... and give me new document"*
  - *"In the website, there are weights that are exceeding value 1... fix those duplicate weights"*
  - *"when im typing a query in 2nd tab the whole screen is lagging when i type something like its refreshing unnecessarily"*
- **Engineering Actions Taken:**
  1. Audited the submission `.docx` page-by-page, fixed prototype contradictions and Table 11 figures (`Stakeholder_Structure_Alignment_Analyzer_Final_Report_v2_3_0.docx`), and generated team presentation scripts (`Group3_Complete_Website_Demo_Script.pdf`).
  2. Detected and pruned 4 leftover legacy stakeholder rows (`1.1x`/`1.2x`) in Meta Period #15 & Snap Period #16 and normalized Pinterest Mock weights to `(C, P, U)` (`1e56bba`), confirming `max_W <= 1.00` across all companies and `20/20` passing tests.
  3. Replaced full-container `innerHTML = ""` teardown in `frontend/src/lib/react-lite.ts` with in-place Virtual DOM reconciliation (`reconcileChildren`, `applyProps`), eliminating keystroke lag and animation replay flashes across all inputs (`fdd485b`).
