# AI Usage, Prompt Engineering & Verification Log (`AI_Log`)

**Course:** Designing Work Organizations (OBHR) — Prof. Pavni Kaushiva (IIM Lucknow, Section B, Group 3)  
**Project:** Stakeholder–Structure Alignment Analyzer (`v2.3.0`)  
**Live App:** https://alignment-analyzer.vercel.app/  
**Target Companies Evaluated:** Meta Platforms, Inc. (`META` Official), Snap Inc. (`SNAP` Official), Pinterest, Inc. (`PINS` Mock)  
**Repository:** https://github.com/ManikBodamwad/Alignment_Analyzer  

---

## Purpose of This Folder

This `AI_Log/` directory provides a complete, auditable record of how Artificial Intelligence was used, guided, constrained, tested, and verified during the design and development of the **Stakeholder–Structure Alignment Analyzer**.

It separates AI usage into two distinct layers for academic evaluation:
1. **Development-Time AI Assistance (Agentic Pair Programming):** How AI was prompted and directed across 6 phased engineering milestones to architect the full-stack application, database schema, scoring engine, and automated tests—including where initial AI outputs were critically audited, debugged, and corrected.
2. **Runtime Application AI Architecture (Embedded Diagnostic Engine):** How the application itself constrains LLM/RAG reasoning using 10 task-specific system prompts, metadata-aware document chunking, a 4-tier evidence classification standard (`FACT`, `COMPANY_CLAIM`, `THIRD_PARTY_CLAIM`, `INFERENCE`), deterministic mathematical scoring, and anti-hallucination validation gates.

---

## Contents of the `AI_Log/` Directory

| File | Description | Evaluation Focus |
|---|---|---|
| [`01_AI_Tools_and_Methodology.md`](./01_AI_Tools_and_Methodology.md) | Overview of AI tools used, division of responsibility between human judgment and AI generation, and academic integrity statement. | Tool attribution & methodology |
| [`02_Prompt_and_Development_Trajectory.md`](./02_Prompt_and_Development_Trajectory.md) | Chronological log of user prompts, architectural decisions, and iterative refinements across Phases 1–6 and deployment. | Prompt progression & iterative design |
| [`03_Verification_Debugging_and_Human_Oversight.md`](./03_Verification_Debugging_and_Human_Oversight.md) | Detailed case studies of errors/limitations in initial AI outputs that were caught, diagnosed, and corrected through testing. | Critical evaluation & quality control |
| [`04_System_Prompts_and_Guardrails_Catalog.md`](./04_System_Prompts_and_Guardrails_Catalog.md) | Complete catalog of the 10 internal AI system prompts, JSON validation schemas, prompt-injection defenses, and scoring rules. | Prompt engineering & epistemic rigor |
| [`05_Diagnostic_Execution_and_Test_Verification_Log.md`](./05_Diagnostic_Execution_and_Test_Verification_Log.md) | Empirical diagnostic outputs for Meta, Snap, and Pinterest, verbatim Groq runtime AI Use Logs, and the 20/20 automated Pytest verification transcript. | Empirical validation & reproducibility |

---

## v2.3.0 Architecture & Live Release Summary

The production system implements the complete **v2.3.0 4-Layer Architecture** and live Vercel deployment:
- **Layer 0 (Theory-Locked Master Catalog & Salience Rubric)**: Fixed 20-item `REQ-*` requirement catalog (`config/requirement_catalog_v2_3.json`) across Daft's 7 structural dimensions (`GOVN`, `CENT`, `FORM`, `SPEC`, `DELE`, `COOR`, `HIER`), deterministic `(C, P, U)` stakeholder salience weights $W(s) = \operatorname{round}((C+P+U)/9, 2)$, two-option course action reforms (`Option A` vs. `Option B`), and Human Gates `H1–H5`.
- **Layer A (Hybrid Vector RAG & Multi-Company SEC Corpus)**: Local 384-dimensional dense vectors via `sentence-transformers/all-MiniLM-L6-v2` indexing **19 official Meta PDFs (`896` chunks)**, **10 official Snap FY2025 PDFs (`407` chunks)**, and a clearly badged **Pinterest `Mock / Sample Data`** benchmark.
- **Layer B (Two-Model Groq Pipeline & Epistemic Gates)**: Batched qualitative applicability and verbatim quote extraction via Groq **`openai/gpt-oss-120b`** (`temperature=0.0`), audited by independent secondary coder **`openai/gpt-oss-20b`** (flagging `Model Split` disagreements), hard substring quote verification (`evidence_validator.py`), `COMPANY_CLAIM <= 3.0` cap, adaptive HTTP 429 retry backoff, disk caching (`storage/cache/`), and JSON audit logging (`storage/cache/ai_use_log.json`).
- **Layer C (Apple Light UI & Deterministic Scoring)**: Streamlined **6-tab Apple Light UI** (`#ffffff`/`#f5f5f7`, `#0071e3` accents, custom vector SVG icons, zero emojis) with in-place DOM reconciliation, Confidence Matrix (`High`/`Medium`/`Low`), Bipartite Tension & Mediation diagram, interactive V2 Cohen's $\kappa$ calculator, V6 Threshold (`1 -> 2`) sensitivity check, and **20/20 passing automated Pytest tests**.


