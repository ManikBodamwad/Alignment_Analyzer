# 5. Empirical Diagnostic Outputs & Automated Test Verification Log

## 5.1 Live Empirical Diagnostic Results (v2.3.0 Verified Database Snapshot)

Below are the verified empirical alignment scores, evidence coverage percentages, `(C, P, U)` rubric-weighted roll-ups, and two-model verification counts stored in the preseeded v2.3.0 database snapshot (`backend/preseeded_database.db.gz`):

| Assessment ID | Company | Assessment Period & Data Provenance | Overall Alignment Score | Evidence Coverage | Strong (`4`) | Partial (`3`) | Misaligned (`1`) | Insufficient (`NULL`) | N/A | 2-Model Splits |
|---:|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| **15** | **Meta Platforms, Inc.** | **FY2025 Comprehensive Assessment `[Official: 19 PDFs, 896 chunks]`** | **77.5%** | **100.0%** (`20/20`) | 4 | 15 | 1 | 0 | 0 | 0 |
| **16** | **Snap Inc.** | **FY2025 Comprehensive Assessment `[Official: 10 PDFs, 407 chunks]`** | **76.0%** | **100.0%** (`18/18`) | 3 | 14 | 1 | 0 | 2 | 5 |
| **4** | **Pinterest, Inc.** | FY2025 Benchmark `[Mock / Sample Data]` | **69.5%** | **75.0%** (`12/16`) | 3 | 6 | 3 | 4 | 0 | N/A |
| **1** | **Meta Platforms, Inc.** | FY2024 Baseline `[Representative Sample Data]` | **34.3%** | **88.2%** | 1 | 1 | 13 | 2 | 0 | N/A |
| **2** | **Meta Platforms, Inc.** | FY2025 Baseline `[Representative Sample Data]` | **59.8%** | **77.8%** | 5 | 3 | 6 | 4 | 0 | N/A |

### Key Analytical Findings Demonstrated by Live v2.3.0 Runs
1. **Full SEC Filings Ingestion — Meta Platforms, Inc. (Period #15: `77.5%` Alignment, `100.0%` Coverage):**
   - Indexed all **19 official Meta PDFs (896 chunks)** against all **20 canonical `REQ-*` requirements** (`9` canonical stakeholders with `(C, P, U)` weights `[0.44..1.00]`, `0.0%` arithmetic drift).
   - Breakdown: **Senior Mgmt & Board `93.8%`**, **Shareholders `70.0%`** (dragged by `REQ-SH-02` Class B dual-class voting entrenchment rated `Potential Misalignment = 1.0`), **Regulators `75.0%`**, **Users `75.0%`**, **Advertisers `75.0%`**, **Employees `75.0%`**, generating `4` tensions and `16` two-option reforms.
2. **Cross-Company Generalization — Snap Inc. (Period #16: `76.0%` Alignment, `100.0%` Coverage):**
   - Ingested **10 genuine Snap FY2025 PDFs (407 chunks)** from `data/snap_filings/` (`10-K`, `EX-99.1`, Terms of Service, Privacy Policy, Teen Protections, H1 2026 Transparency Report, Transparency Hub, Human Rights, Advertising & Creator Monetization policies) while skipping 2 misplaced Meta PDFs.
   - Without changing a single line of engine code, Snap achieved **Strong/High User & Teen Safety (`91.7%`)** and **Employees (`83.3%`)** alongside weaker **Shareholders (`60.0%`)** due to non-voting Class A stock, with `4` tensions, `15` two-option reforms, and **`5` two-model disagreements** (`openai/gpt-oss-120b` vs. `openai/gpt-oss-20b`) flagged for Gate `H3`.
3. **Explicit Provenance Separation — Pinterest (`Mock / Sample Data`):**
   - Automatically detected and badged **`Mock / Sample Data`** in the header switcher (`PINS Mock`) and dashboard provenance banner (`69.5%`, `75.0%` coverage) so mock benchmarks are never conflated with official SEC filings.

---

## 5.2B Runtime Groq API Execution Log Excerpt (`storage/cache/ai_use_log.json`)

Verbatim sample of real live API executions recorded during the v2.3.0 Snap Period #16 & Meta Period #15 pipeline runs (`2026-12-07 UTC`):

```text
Timestamp (UTC)     | Prompt Stage                        | Model               | Status         | Latency
--------------------+-------------------------------------+---------------------+----------------+----------
2026-12-07T12:48:03 | v23_catalog_eval_batch              | openai/gpt-oss-120b | success        | 5028.8ms
2026-12-07T12:48:07 | v23_catalog_eval_batch              | openai/gpt-oss-120b | success        | 4018.3ms
2026-12-07T12:48:27 | v23_catalog_eval_batch              | openai/gpt-oss-120b | success        | 20124.3ms  (incl. 429 retry backoff)
2026-12-07T12:48:50 | v23_catalog_eval_batch              | openai/gpt-oss-120b | success        | 22751.5ms  (incl. 429 retry backoff)
2026-12-07T12:49:12 | organizational_structure_extraction | openai/gpt-oss-120b | success        | 22471.6ms
2026-12-07T12:49:25 | v23_two_model_verification          | openai/gpt-oss-20b  | success        | 2799.9ms
2026-12-07T12:49:27 | v23_two_model_verification          | openai/gpt-oss-20b  | success        | 1514.1ms
2026-12-07T12:52:25 | v23_catalog_eval_batch              | openai/gpt-oss-120b | success        | 20548.3ms
2026-12-07T12:52:53 | v23_catalog_eval_batch              | openai/gpt-oss-120b | success        | 28595.7ms
2026-12-07T12:52:55 | organizational_structure_extraction | openai/gpt-oss-120b | cache_hit      | 0.0ms
2026-12-07T12:53:09 | stakeholder_conflicts               | openai/gpt-oss-120b | fallback_error | 13204.9ms  (LLMConflictList fallback)
2026-12-07T12:53:10 | v23_two_model_verification          | openai/gpt-oss-20b  | success        | 1225.0ms
2026-12-07T12:53:12 | v23_two_model_verification          | openai/gpt-oss-20b  | success        | 1453.4ms
```

---

## 5.2 Automated Verification Suite Mapping (All 20 Scenarios)

All 20 test scenarios are verified in [`tests/test_alignment_analyzer.py`](../tests/test_alignment_analyzer.py):

| Scenario # | Required Test Scenario | Pytest Function | Verified Behavior |
|---:|---|---|---|
| **1** | Clearly documented stakeholder policy | `test_scenario_1_and_2_documented_policy_and_new_governance_mechanism` | Extracts formal committee/policy as `FACT` with exact page & section citation. |
| **2** | Publicly announced new governance mechanism | `test_scenario_1_and_2_documented_policy_and_new_governance_mechanism` | Discovers company-specific expectations (`is_discovered_from_docs = True`) and extracts `OrganizationalUnit` records. |
| **3** | Company makes a claim without independent verification | `test_scenario_3_company_claim_without_independent_verification` | Classifies self-reported brochure statements as `COMPANY_CLAIM` and caps alignment at `Partial Alignment` (`3.0`), never `Strong Alignment` (`4.0`). |
| **4** | Two documents contain conflicting information | `test_scenario_4_conflicting_documents_detection` | Detects competing claims between company disclosures and regulatory/audit findings, flagging `is_contradictory = True`. |
| **5** | Important capability has insufficient public evidence | `test_scenario_5_insufficient_public_evidence_handling` | Classifies as `Insufficient Evidence` with `numeric_score = None` (excluded from denominator) and reduces `evidence_coverage_pct`. |
| **6** | Stakeholder has competing expectations with another stakeholder | `test_scenario_6_competing_stakeholder_expectations` | Populates `StakeholderConflict` records with Stakeholder A/B, involved units, current resolution mechanisms, weaknesses, and recommended governance. |
| **7** | New assessment period created using updated documents | `test_scenario_7_and_8_new_period_and_historical_comparison` | Creates isolated `AssessmentPeriod` without overwriting historical documents. |
| **8** | Historical assessment compared with current assessment | `test_scenario_7_and_8_new_period_and_historical_comparison` | Computes alignment delta, coverage delta, dimension shifts, new capabilities, and document date-difference advisories. |
| **9** | Document fails to process | `test_scenario_9_document_fails_to_process` | Gracefully catches corrupted PDF binary headers, sets `processing_status = "failed"`, and records `error_message`. |
| **10** | AI-generated conclusion has no supporting evidence | `test_scenario_10_validation_gate_rejects_unsupported_ai_conclusion` | Triggers `EVIDENCE VALIDATION GATE` and automatically downgrades unsupported claims to `Insufficient Evidence` (`numeric_score = None`). |
| **11** | Untrusted document prompt-injection attack | `test_prompt_injection_defense_in_uploaded_document` | Redacts adversarial instructions (`[SECURITY REDACTED...]`) and sets `prompt_injection_flag = True`. |
| **12** | Evaluator manual override & score recalculation | `test_manual_override_and_score_recalculation_with_audit_trail` | Persists `ManualOverride` and `AuditLog` with mandatory justification and recalculates overall scores. |
| **13** | 14-section report & binary exports (`PDF`, `DOCX`, `CSV`, `XLSX`) | `test_report_generation_and_binary_exports_pdf_docx_csv_xlsx` | Verifies all 14 report sections and round-trip extraction of generated `.pdf`, `.docx`, `.csv`, and `.xlsx` files. |
| **14** | Groq LLM configuration & executive synthesis endpoint | `test_groq_llm_config_and_ai_synthesis_endpoint` | Verifies Groq LLM provider instantiation, fallback behavior, and structured JSON executive synthesis generation. |
| **15** | Strict evidence validator & hallucination rejection gate | `test_evidence_validator_provenance_and_hallucination_rejection` | Tests quotation normalization, chunk matching, unlocatable quote rejection, and capping of `COMPANY_CLAIM` at Partial Alignment (3.0). |
| **16** | Theory-grounded salience weighting & manual override cycle | `test_theory_grounded_salience_weighting_and_manual_override_cycle` | Verifies P/L/U salience calibration, manual weight override logging, and one-click theory reset. |
| **17** | Class demo 6-stage flow & 10-case accuracy audit | `test_demo_flow_and_accuracy_benchmark_audit` | Verifies 10/10 benchmark accuracy/F1 (`100.0%`), `0.0%` math drift, and full pipeline stage trace. |
| **18** | v2.3.0 `(C, P, U)` rubric, 20-item catalog & `H1` gate | `test_v23_rubric_and_20_item_catalog` | Verifies `2.3.0` 20-item catalog lock, $W(s) = (C+P+U)/9$ equation, `H1` sign-off persistence, and reset. |
| **19** | V2 Cohen's kappa & V6 threshold sensitivity (`1 -> 2`) | `test_v23_cohens_kappa_and_threshold_sensitivity` | Verifies Cohen's $\kappa$ endpoint (`1.0` on exact agreement, $\ge 0.70$ pass check), `V6` sensitivity payload, and `/ai-use-log`. |
| **20** | Official Snap FY2025 vs. Pinterest Mock provenance isolation | `test_snap_official_vs_pinterest_mock_provenance` | Verifies Pinterest is flagged `is_mock_data=True` while Snap Official Period #16 reports $\ge 10$ official docs & 20 catalog items. |

---

## 5.3 Verbatim Pytest Execution Output (`20/20` Passed)

```text
$ HF_HUB_OFFLINE=1 ./.venv/bin/python -m pytest tests/test_alignment_analyzer.py -v
============================= test session starts ==============================
platform darwin -- Python 3.13.2, pytest-9.1.0, pluggy-1.6.0 -- Alignment_Analyzer/.venv/bin/python
cachedir: .pytest_cache
rootdir: /Users/manikbodamwad/Desktop/Agentic Automation Projects/Alignment_Analyzer
plugins: cov-7.1.0, asyncio-1.4.0, langsmith-0.8.15, anyio-4.15.1
asyncio: mode=Mode.STRICT, debug=False, asyncio_default_fixture_loop_scope=None, asyncio_default_test_loop_scope=function
collecting ... collected 20 items

tests/test_alignment_analyzer.py::test_initial_companies_and_priorities PASSED [  5%]
tests/test_alignment_analyzer.py::test_scenario_1_and_2_documented_policy_and_new_governance_mechanism PASSED [ 10%]
tests/test_alignment_analyzer.py::test_scenario_3_company_claim_without_independent_verification PASSED [ 15%]
tests/test_alignment_analyzer.py::test_scenario_4_conflicting_documents_detection PASSED [ 20%]
tests/test_alignment_analyzer.py::test_scenario_5_insufficient_public_evidence_handling PASSED [ 25%]
tests/test_alignment_analyzer.py::test_scenario_6_competing_stakeholder_expectations PASSED [ 30%]
tests/test_alignment_analyzer.py::test_scenario_7_and_8_new_period_and_historical_comparison PASSED [ 35%]
tests/test_alignment_analyzer.py::test_scenario_9_document_fails_to_process PASSED [ 40%]
tests/test_alignment_analyzer.py::test_scenario_10_validation_gate_rejects_unsupported_ai_conclusion PASSED [ 45%]
tests/test_alignment_analyzer.py::test_prompt_injection_defense_in_uploaded_document PASSED [ 50%]
tests/test_alignment_analyzer.py::test_manual_override_and_score_recalculation_with_audit_trail PASSED [ 55%]
tests/test_alignment_analyzer.py::test_report_generation_and_binary_exports_pdf_docx_csv_xlsx PASSED [ 60%]
tests/test_alignment_analyzer.py::test_json_repair_utility PASSED        [ 65%]
tests/test_alignment_analyzer.py::test_groq_llm_config_and_ai_synthesis_endpoint PASSED [ 70%]
tests/test_alignment_analyzer.py::test_evidence_validator_provenance_and_hallucination_rejection PASSED [ 75%]
tests/test_alignment_analyzer.py::test_theory_grounded_salience_weighting_and_manual_override_cycle PASSED [ 80%]
tests/test_alignment_analyzer.py::test_demo_flow_and_accuracy_benchmark_audit PASSED [ 85%]
tests/test_alignment_analyzer.py::test_v23_rubric_and_20_item_catalog PASSED [ 90%]
tests/test_alignment_analyzer.py::test_v23_cohens_kappa_and_threshold_sensitivity PASSED [ 95%]
tests/test_alignment_analyzer.py::test_snap_official_vs_pinterest_mock_provenance PASSED [100%]

============================= 20 passed in 14.03s ==============================
```
