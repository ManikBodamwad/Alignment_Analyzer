# 1. AI Tools, Architecture & Division of Responsibility

## 1.1 Overview of AI Usage

In building the **Stakeholder–Structure Alignment Analyzer**, AI was utilized across two distinct dimensions:

| Dimension | Role | Tools / Components |
|---|---|---|
| **1. Development-Time AI (Software Engineering & Architecture)** | Assisted in scaffolding the 15-table SQLAlchemy/SQLite schema, FastAPI REST endpoints, TypeScript frontend components (`react-lite` VDOM engine + 6 workflow views), OOXML report audits, and the 20-test Pytest verification suite under human architectural direction and debugging. | Google Antigravity Agentic Coding Assistant (Gemini model family) |
| **2. Runtime Application AI (Embedded Diagnostic Engine)** | Runs inside the live web app across Layers A & B: local dense vector RAG (`all-MiniLM-L6-v2`, 384-dim) retrieves same-year passages; **Groq primary model (`openai/gpt-oss-120b`)** performs applicability screening and verbatim quote extraction; **Groq secondary model (`openai/gpt-oss-20b`)** independently cross-checks quotes and flags disagreements (`Model Split`). Pure Python (`theory_engine.py`, `scoring_engine.py`) computes every score deterministically. | **Groq Cloud LLMs (`openai/gpt-oss-120b` + `openai/gpt-oss-20b`)** + Local `all-MiniLM-L6-v2` RAG + Deterministic Python (`scoring_engine.py` / `evidence_validator.py`) |

---

## 1.2 Human-in-the-Loop Governance & Division of Responsibility

Rather than allowing an LLM to act as an unconstrained "black-box" scorer or generic chatbot, strict **4-layer boundaries (Layer 0 -> Layer A -> Layer B -> Layer C)** were established between **what AI is allowed to do** and **what is governed by course theory, deterministic code, and human checkpoints (`H1–H5`)**:

1. **Theory-Locked Layer 0 & Two-Level Weighting (`theory_engine.py`, `config/requirement_catalog_v2_3.json`):**
   - The AI is **prohibited** from inventing, deleting, or rewording requirements. Every company is evaluated against the exact **20 canonical `REQ-*` requirements** across Daft's 7 structural dimensions, weighted **`2.0` (Critical)** or **`1.0` (Standard)** under Duncan's environmental uncertainty framework.
   - Default stakeholder weights follow the **Resource Dependence & Stakeholder Salience `(C, P, U)` rubric** ($1$–$3$ ordinal scale):
     $$W(s) = \operatorname{round}\!\left(\frac{C_s + P_s + U_s}{9},\ 2\right) \in [0.33,\ 1.00]$$
     Users can override `(C, P, U)` live in Tab `02` or reset to textbook defaults with 1 click.
2. **Deterministic Mathematical Scoring (`scoring_engine.py` — Zero AI Arithmetic):**
   - The AI can only select discrete qualitative labels (`Strong Alignment`, `Partial Alignment`, `Potential Misalignment`, `Insufficient Evidence`, `Not Applicable`) backed by verified citations.
   - Python maps verified labels to an asymmetric scale (`Strong = 4.0`, `Partial = 3.0`, `Misalignment = 1.0`, `Insufficient/N/A = NULL` — intentionally skipping `2.0` so active structural failures pull scores down sharply) and computes:
     $$\text{Score}(s) = \frac{\sum_{r \in A(s)} \text{score}_r \cdot w(r)}{\sum_{r \in A(s)} w(r)} \div 4.0 \times 100 \qquad \text{Overall Alignment \%} = \frac{\sum_s \text{Score}(s) \cdot W(s)}{\sum_s W(s)}$$
3. **Distinguishing Evidence Coverage & Confidence from Alignment:**
   - Missing public disclosure is **never** assigned a zero score; `Insufficient Evidence` items are excluded from the alignment denominator and reported separately via **Evidence Coverage %** and **Confidence Matrix** (`High` = Coverage $\ge 70\%$ and Fact/3P share $\ge 50\%$; `Medium` = $\ge 40\%$ or $\ge 25\%$; `Low` otherwise).
4. **Skepticism Toward Corporate Self-Reporting (`COMPANY_CLAIM` Rule & Two-Model Cross-Check):**
   - Company assertions without independent verification are **capped at `Partial Alignment` (`3.0`)**, never `Strong Alignment` (`4.0`). All verbatim quotes must pass substring verification (`evidence_validator.py`), and `openai/gpt-oss-20b` cross-checks `openai/gpt-oss-120b` to surface `Model Split` disagreements for review.
5. **Human Checkpoints `H1–H5`, Manual Overrides & AI Use Audit Trail:**
   - Evaluators verify every layer across five sign-off gates (`H1` Catalog/Weights, `H2` Filings Completeness, `H3` Quotes & Overrides, `H4` Tensions, `H5` Option A/B Reforms), record manual overrides in `manual_overrides` and `audit_logs`, and log every Groq call in `storage/cache/ai_use_log.json`.

