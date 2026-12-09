"""
v2.3.0 Theory-Locked Salience & Requirement Catalog Engine.

Operationalizes Prof. Pavni Kaushiva's Designing Work Organizations (2026) & Daft (2021) blueprint:
1. Stakeholder Salience & Resource Dependence Rubric on ordinal 1-3 scales:
   W(s) = round((C_s + P_s + U_s) / 9.0, 2) in [0.33, 1.00]
2. Theory-Locked 20-item Canonical Master Requirement Catalog (config/requirement_catalog_v2_3.json)
   mapped across Daft's 7 structural dimensions (GOVN, CENT, FORM, DELE, HIER, COOR, SPEC).
3. Confidence Matrix (High/Medium/Low combining Evidence Coverage % and FACT-tier share).
4. V6 Sensitivity Check (Threshold 1 -> Threshold 2) and H1-H5 Human-in-the-Loop Gate Sign-Offs.
"""

from functools import lru_cache
import json
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from backend.config import BASE_DIR
from backend.models import (
    AlignmentAssessment,
    AssessmentPeriod,
    Document,
    DocumentChunk,
    EvidenceRecord,
    Recommendation,
    ScoringConfiguration,
    Stakeholder,
    StakeholderConflict,
    StakeholderExpectation,
)
from backend.security import log_audit_event
from backend.services.scoring_engine import map_classification_to_score, recalculate_assessment_scores

CATALOG_PATH = BASE_DIR / "config" / "requirement_catalog_v2_3.json"


@lru_cache(maxsize=1)
def load_catalog() -> Dict[str, Any]:
    """Load version-controlled Layer 0 Theory-Locked Master Catalog (v2.3.0)."""
    return json.loads(CATALOG_PATH.read_text(encoding="utf-8"))


def compute_rubric_weight(c: int, p: int, u: int) -> float:
    """Compute deterministic stakeholder weight W(s) = round((C + P + U) / 9.0, 2)."""
    for label, val in (("C", c), ("P", p), ("U", u)):
        if val not in (1, 2, 3):
            raise ValueError(f"Ordinal rubric score {label}={val} must be 1, 2, or 3.")
    return round((c + p + u) / 9.0, 2)


def detect_period_provenance(db: Session, period: AssessmentPeriod) -> Dict[str, Any]:
    """
    Distinguish Verified Official SEC Filings / Policies from Mock / Representative Sample Data.
    Never leaves mock benchmarks unmarked.
    """
    docs = (
        db.query(Document)
        .filter(
            Document.assessment_period_id == period.id,
            Document.is_archived == False,  # noqa: E712
            Document.processing_status == "completed",
        )
        .all()
    )
    chunks_count = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.assessment_period_id == period.id)
        .count()
    )
    title_l = (period.title or "").lower()
    has_10k_pdf = any(
        d.file_type.upper() == "PDF" and ("10-k" in d.title.lower() or "10-k" in d.category.lower() or "annual report" in d.category.lower())
        for d in docs
    )
    is_mock = (
        "sample data" in title_l
        or "mock" in title_l
        or (not has_10k_pdf and chunks_count < 25)
    )
    return {
        "is_mock_data": bool(is_mock),
        "provenance_badge": "Mock / Sample Data" if is_mock else "Official SEC Filings",
        "provenance_detail": (
            f"Contains representative sample excerpts ({len(docs)} docs, {chunks_count} chunks) for benchmark comparison."
            if is_mock
            else f"Grounded in {len(docs)} ingested official filings/policies ({chunks_count} indexed chunks)."
        ),
        "completed_documents": len(docs),
        "indexed_chunks": chunks_count,
    }


def seed_v23_catalog_for_period(db: Session, period: AssessmentPeriod) -> Dict[str, Any]:
    """
    Initialize or synchronize a period's stakeholders and expectations strictly against the
    Theory-Locked v2.3.0 Master Catalog (9 stakeholders, 20 canonical REQ-* items).
    Zero LLM-invented requirements.
    """
    catalog = load_catalog()
    existing_shs = (
        db.query(Stakeholder)
        .filter(Stakeholder.assessment_period_id == period.id)
        .all()
    )
    sh_by_slug = {s.slug: s for s in existing_shs}

    chunks_text = " ".join(
        c.content.lower()
        for c in db.query(DocumentChunk)
        .filter(DocumentChunk.assessment_period_id == period.id)
        .limit(60)
        .all()
    )

    rubric_meta: Dict[str, Any] = {}
    canonical_sh_by_slug: Dict[str, Stakeholder] = {}

    for sh_def in catalog["stakeholders"]:
        slug = sh_def["slug"]
        cpu = sh_def["default_cpu"]
        w_val = compute_rubric_weight(cpu["c"], cpu["p"], cpu["u"])

        is_active = True
        if sh_def.get("conditional"):
            kws = sh_def.get("activation_keywords") or []
            is_active = any(kw in chunks_text for kw in kws) if chunks_text else True

        sh = sh_by_slug.get(slug)
        if not sh:
            sh = Stakeholder(
                company_id=period.company_id,
                assessment_period_id=period.id,
                name=sh_def["name"],
                category=sh_def["category"],
                slug=slug,
                importance_weight=w_val,
                influence_level=sh_def["influence_level"],
                dependence_level=sh_def["dependence_level"],
                key_interests=sh_def["key_interests"],
                concerns_and_risks=sh_def["concerns_and_risks"],
                relevant_policies=sh_def["relevant_policies"],
                potential_conflicts=sh_def["potential_conflicts"],
            )
            db.add(sh)
            db.flush()
        else:
            sh.name = sh_def["name"]
            sh.category = sh_def["category"]
            sh.importance_weight = w_val
            sh.influence_level = sh_def["influence_level"]
            sh.dependence_level = sh_def["dependence_level"]

        canonical_sh_by_slug[slug] = sh
        rubric_meta[str(sh.id)] = {
            "slug": slug,
            "c": cpu["c"],
            "p": cpu["p"],
            "u": cpu["u"],
            "default_c": cpu["c"],
            "default_p": cpu["p"],
            "default_u": cpu["u"],
            "weight": w_val,
            "default_weight": w_val,
            "is_manual": False,
            "tier": sh_def["tier"],
            "conditional": bool(sh_def.get("conditional")),
            "conditional_active": is_active,
            "course_criterion": sh_def["course_criterion"],
            "theoretical_rationale": sh_def["theoretical_rationale"],
        }

    # Remap & prune legacy pre-v2.3.0 duplicate stakeholder rows (executive_leadership, board_of_directors, etc.)
    legacy_slug_map = {
        "executive_leadership": "senior_mgmt_board",
        "board_of_directors": "senior_mgmt_board",
        "business_partners": "suppliers_partners",
        "society": "communities",
    }
    for old_sh in existing_shs:
        target_slug = legacy_slug_map.get(old_sh.slug)
        if not target_slug or target_slug not in canonical_sh_by_slug:
            continue
        target_sh = canonical_sh_by_slug[target_slug]
        if old_sh.id == target_sh.id:
            continue
        db.query(StakeholderConflict).filter(
            StakeholderConflict.assessment_period_id == period.id,
            StakeholderConflict.stakeholder_a_id == old_sh.id,
        ).update(
            {"stakeholder_a_id": target_sh.id, "stakeholder_a_name": target_sh.name},
            synchronize_session=False,
        )
        db.query(StakeholderConflict).filter(
            StakeholderConflict.assessment_period_id == period.id,
            StakeholderConflict.stakeholder_b_id == old_sh.id,
        ).update(
            {"stakeholder_b_id": target_sh.id, "stakeholder_b_name": target_sh.name},
            synchronize_session=False,
        )
        for model_cls in (EvidenceRecord, AlignmentAssessment, StakeholderExpectation, Recommendation):
            db.query(model_cls).filter(
                model_cls.assessment_period_id == period.id,
                model_cls.stakeholder_id == old_sh.id,
            ).update({"stakeholder_id": target_sh.id}, synchronize_session=False)
        rubric_meta.pop(str(old_sh.id), None)
        db.delete(old_sh)
    db.flush()

    # Seed the exact 20 canonical REQ-* items
    existing_exps = (
        db.query(StakeholderExpectation)
        .filter(StakeholderExpectation.assessment_period_id == period.id)
        .all()
    )
    exp_by_prefix: Dict[str, StakeholderExpectation] = {}
    for e in existing_exps:
        if e.title.startswith("REQ-"):
            code = e.title.split(":", 1)[0].strip()
            exp_by_prefix[code] = e

    created_or_matched = 0
    for req_def in catalog["requirements"]:
        req_id = req_def["req_id"]
        sh = canonical_sh_by_slug.get(req_def["stakeholder_slug"])
        if not sh:
            continue
        exp = exp_by_prefix.get(req_id)
        if not exp:
            exp = StakeholderExpectation(
                stakeholder_id=sh.id,
                assessment_period_id=period.id,
                title=req_def["title"],
                description=req_def["description"],
                requirement_weight=float(req_def["weight"]),
                priority_category=f"{req_def['criticality']} ({req_def['dimension_abbrev']})",
                is_discovered_from_docs=False,
                mapped_dimension_codes=[req_def["dimension_code"]],
            )
            db.add(exp)
        else:
            exp.stakeholder_id = sh.id
            exp.title = req_def["title"]
            exp.description = req_def["description"]
            exp.requirement_weight = float(req_def["weight"])
            exp.priority_category = f"{req_def['criticality']} ({req_def['dimension_abbrev']})"
            exp.is_discovered_from_docs = False
            exp.mapped_dimension_codes = [req_def["dimension_code"]]
        created_or_matched += 1

    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == period.id)
        .first()
    )
    if not config:
        config = ScoringConfiguration(assessment_period_id=period.id)
        db.add(config)
        db.flush()

    sh_json = dict(config.stakeholder_weights or {})
    sh_json["_v23_rubric"] = rubric_meta
    config.stakeholder_weights = sh_json

    req_json = dict(config.requirement_weights or {})
    if "_h_gates" not in req_json:
        req_json["_h_gates"] = {
            g["gate_id"]: {
                "gate_id": g["gate_id"],
                "title": g["title"],
                "layer": g["layer"],
                "description": g["description"],
                "approved": g["gate_id"] in ("H1", "H2"),
                "approved_by": "Theory Engine v2.3.0" if g["gate_id"] in ("H1", "H2") else None,
                "notes": "Auto-verified on catalog initialization." if g["gate_id"] in ("H1", "H2") else "",
            }
            for g in catalog["human_gates"]
        }
    config.requirement_weights = req_json
    db.commit()

    return {
        "stakeholders_count": len(canonical_sh_by_slug),
        "requirements_count": created_or_matched,
    }


def _compute_confidence_tier(coverage_pct: float, fact_share_pct: float) -> str:
    """v2.3.0 Confidence Matrix combining coverage % and Fact/3P-tier share."""
    if coverage_pct >= 70.0 and fact_share_pct >= 50.0:
        return "High"
    if coverage_pct >= 40.0 or fact_share_pct >= 25.0:
        return "Medium"
    return "Low"


def _resolve_catalog_def_for_stakeholder(
    sh: Stakeholder, catalog: Dict[str, Any]
) -> Dict[str, Any]:
    for item in catalog["stakeholders"]:
        if sh.slug == item["slug"] or sh.slug in item.get("legacy_slugs", []):
            return item
    return {
        "slug": sh.slug,
        "name": sh.name,
        "tier": "Major" if sh.category == "External" else "Secondary",
        "conditional": False,
        "course_criterion": "Stakeholder effectiveness",
        "default_cpu": {"c": 2, "p": 2, "u": 2},
        "default_weight": 0.67,
        "theoretical_rationale": "Standard course constituent weighting.",
    }


def get_v23_rubric_and_confidence_report(
    db: Session, assessment_period_id: int
) -> Dict[str, Any]:
    """
    Build the comprehensive v2.3.0 Layer 0 Rubric, Confidence Matrix, H1-H5 Sign-Off Gates,
    Two-Model Disagreement summary, and V6 Threshold (1 -> 2) Sensitivity Report.
    """
    period = (
        db.query(AssessmentPeriod)
        .filter(AssessmentPeriod.id == assessment_period_id)
        .first()
    )
    if not period:
        raise ValueError(f"AssessmentPeriod {assessment_period_id} not found.")

    catalog = load_catalog()
    provenance = detect_period_provenance(db, period)
    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == assessment_period_id)
        .first()
    )
    sh_json = dict((config.stakeholder_weights if config else None) or {})
    req_json = dict((config.requirement_weights if config else None) or {})
    saved_rubric = dict(sh_json.get("_v23_rubric") or {})
    saved_gates = dict(req_json.get("_h_gates") or {})
    disagreements_map = dict(req_json.get("_two_model_disagreements") or {})
    action_options_map = dict(req_json.get("_action_options") or {})

    stakeholders = (
        db.query(Stakeholder)
        .filter(Stakeholder.assessment_period_id == assessment_period_id)
        .order_by(Stakeholder.id.asc())
        .all()
    )
    expectations = (
        db.query(StakeholderExpectation)
        .filter(StakeholderExpectation.assessment_period_id == assessment_period_id)
        .order_by(StakeholderExpectation.id.asc())
        .all()
    )
    assessments = (
        db.query(AlignmentAssessment)
        .filter(AlignmentAssessment.assessment_period_id == assessment_period_id)
        .all()
    )
    evidence_by_id = {
        e.id: e
        for e in db.query(EvidenceRecord)
        .filter(EvidenceRecord.assessment_period_id == assessment_period_id)
        .all()
    }

    # Default H1-H5 gates if not saved yet
    h_gates: List[Dict[str, Any]] = []
    for g in catalog["human_gates"]:
        gid = g["gate_id"]
        saved_g = saved_gates.get(gid) or {}
        h_gates.append({
            "gate_id": gid,
            "title": g["title"],
            "layer": g["layer"],
            "description": g["description"],
            "approved": bool(saved_g.get("approved", gid in ("H1", "H2") and not provenance["is_mock_data"])),
            "approved_by": saved_g.get("approved_by"),
            "notes": saved_g.get("notes", ""),
        })

    # Per-stakeholder Rubric + Confidence Matrix + Threshold 1->2 Sensitivity
    rubric_rows: List[Dict[str, Any]] = []
    t1_num = 0.0
    t1_den = 0.0
    t2_num = 0.0
    t2_den = 0.0
    dropped_at_t2: List[str] = []
    manual_count = 0

    for sh in stakeholders:
        c_def = _resolve_catalog_def_for_stakeholder(sh, catalog)
        saved = saved_rubric.get(str(sh.id)) or {}
        def_cpu = c_def["default_cpu"]
        c_val = int(saved.get("c", def_cpu["c"]))
        p_val = int(saved.get("p", def_cpu["p"]))
        u_val = int(saved.get("u", def_cpu["u"]))
        default_w = compute_rubric_weight(def_cpu["c"], def_cpu["p"], def_cpu["u"])
        rubric_w = compute_rubric_weight(c_val, p_val, u_val)
        active_w = round(float(sh.importance_weight), 2)
        is_manual = bool(saved.get("is_manual", False)) or (c_val, p_val, u_val) != (
            def_cpu["c"],
            def_cpu["p"],
            def_cpu["u"],
        ) or abs(active_w - default_w) >= 0.05
        if is_manual:
            manual_count += 1

        sh_aas = [a for a in assessments if a.stakeholder_id == sh.id]
        assessed = [
            a
            for a in sh_aas
            if a.classification in ("Strong Alignment", "Partial Alignment", "Potential Misalignment")
            and a.numeric_score is not None
        ]
        # Fact share across linked evidence records for this stakeholder
        ev_ids = [eid for a in assessed for eid in (a.evidence_ids or [])]
        evs = [evidence_by_id[eid] for eid in ev_ids if eid in evidence_by_id]
        fact_cnt = sum(1 for e in evs if e.evidence_classification in ("FACT", "THIRD_PARTY_CLAIM"))
        fact_share_pct = round((fact_cnt / len(evs)) * 100.0, 1) if evs else 0.0
        cov_pct = float(sh.evidence_coverage_pct or 0.0)
        conf_tier = _compute_confidence_tier(cov_pct, fact_share_pct)

        if sh.alignment_score is not None and len(assessed) >= 1:
            t1_num += float(sh.alignment_score) * active_w
            t1_den += active_w
            if len(assessed) >= 2:
                t2_num += float(sh.alignment_score) * active_w
                t2_den += active_w
            else:
                dropped_at_t2.append(sh.name)

        rubric_rows.append({
            "stakeholder_id": sh.id,
            "slug": sh.slug,
            "name": sh.name,
            "category": sh.category,
            "tier": saved.get("tier", c_def.get("tier", "Major")),
            "conditional": bool(c_def.get("conditional", False)),
            "conditional_active": bool(saved.get("conditional_active", True)),
            "course_criterion": c_def.get("course_criterion", "Stakeholder effectiveness"),
            "c": c_val,
            "p": p_val,
            "u": u_val,
            "default_c": def_cpu["c"],
            "default_p": def_cpu["p"],
            "default_u": def_cpu["u"],
            "rubric_weight": rubric_w,
            "default_weight": default_w,
            "active_weight": active_w,
            "is_manual": is_manual,
            "theoretical_rationale": c_def.get("theoretical_rationale", ""),
            "alignment_score": sh.alignment_score,
            "evidence_coverage_pct": cov_pct,
            "fact_share_pct": fact_share_pct,
            "confidence_tier": conf_tier,
            "assessed_count": len(assessed),
            "applicable_count": sum(1 for a in sh_aas if a.classification != "Not Applicable"),
        })

    score_t1 = round(t1_num / t1_den, 1) if t1_den > 0 else None
    score_t2 = round(t2_num / t2_den, 1) if t2_den > 0 else None
    sensitivity_delta = (
        round(score_t2 - score_t1, 2) if (score_t1 is not None and score_t2 is not None) else 0.0
    )

    sh_name_by_id = {s.id: s.name for s in stakeholders}
    is_v23_catalog = any(e.title.startswith("REQ-") for e in expectations)
    catalog_rows: List[Dict[str, Any]] = []
    aa_by_exp = {a.expectation_id: a for a in assessments}

    for exp in expectations:
        aa = aa_by_exp.get(exp.id)
        req_code = exp.title.split(":", 1)[0].strip() if exp.title.startswith("REQ-") else f"EXP-{exp.id}"
        aa_evs = [
            evidence_by_id[eid]
            for eid in ((aa.evidence_ids if aa else []) or [])
            if eid in evidence_by_id
        ]
        ev_fact = sum(1 for e in aa_evs if e.evidence_classification in ("FACT", "THIRD_PARTY_CLAIM"))
        cell_fact_pct = round((ev_fact / len(aa_evs)) * 100.0, 1) if aa_evs else 0.0
        cell_conf = _compute_confidence_tier(100.0 if aa_evs else 0.0, cell_fact_pct)
        disagreement = disagreements_map.get(str(exp.id)) or (
            disagreements_map.get(str(aa.id)) if aa else None
        )

        catalog_rows.append({
            "expectation_id": exp.id,
            "req_id": req_code,
            "stakeholder_id": exp.stakeholder_id,
            "stakeholder_name": sh_name_by_id.get(exp.stakeholder_id, "Stakeholder"),
            "title": exp.title,
            "description": exp.description,
            "dimension_code": (exp.mapped_dimension_codes or ["governance"])[0],
            "weight": round(float(exp.requirement_weight), 2),
            "criticality": "Critical" if exp.requirement_weight >= 1.5 else "Standard",
            "is_discovered_from_docs": bool(exp.is_discovered_from_docs),
            "classification": aa.classification if aa else "Insufficient Evidence",
            "numeric_score": aa.numeric_score if aa else None,
            "confidence_tier": cell_conf if aa and aa.classification != "Insufficient Evidence" else "Low",
            "fact_share_pct": cell_fact_pct,
            "two_model_disagreement": disagreement,
            "action_options": action_options_map.get(str(aa.id)) if aa else None,
        })

    return {
        "assessment_period_id": assessment_period_id,
        "period_title": period.title,
        "fiscal_year": period.fiscal_year,
        "catalog_version": "2.3.0" if is_v23_catalog else "2.2-compat",
        "is_theory_locked_catalog": is_v23_catalog,
        "provenance": provenance,
        "rubric_equation": "W(s) = round((C_s + P_s + U_s) / 9.0, 2) in [0.33, 1.00], where C, P, U in {1: Low, 2: Moderate, 3: High}",
        "manual_override_count": manual_count,
        "stakeholder_rubric": rubric_rows,
        "requirement_catalog": catalog_rows,
        "human_gates": h_gates,
        "threshold_sensitivity": {
            "active_threshold": config.min_evidence_threshold if config else 1,
            "score_at_threshold_1": score_t1,
            "score_at_threshold_2": score_t2,
            "delta_t1_to_t2": sensitivity_delta,
            "dropped_at_threshold_2": dropped_at_t2,
        },
        "two_model_disagreements": [
            r for r in catalog_rows if r.get("two_model_disagreement")
        ],
    }


def update_stakeholder_rubric_tuple(
    db: Session,
    assessment_period_id: int,
    stakeholder_id: int,
    c: int,
    p: int,
    u: int,
    justification: Optional[str],
    actor: str,
    role: str,
) -> Dict[str, Any]:
    """Update a stakeholder's (C, P, U) ordinal rubric ratings, recalculate weight & score, and log to AuditLog."""
    sh = (
        db.query(Stakeholder)
        .filter(
            Stakeholder.id == stakeholder_id,
            Stakeholder.assessment_period_id == assessment_period_id,
        )
        .first()
    )
    if not sh:
        raise ValueError(f"Stakeholder {stakeholder_id} not found in period {assessment_period_id}.")

    new_w = compute_rubric_weight(c, p, u)
    before = {"importance_weight": sh.importance_weight}
    sh.importance_weight = new_w

    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == assessment_period_id)
        .first()
    )
    if not config:
        config = ScoringConfiguration(assessment_period_id=assessment_period_id)
        db.add(config)
        db.flush()

    sh_json = dict(config.stakeholder_weights or {})
    rubric = dict(sh_json.get("_v23_rubric") or {})
    prev_entry = dict(rubric.get(str(sh.id)) or {})
    rubric[str(sh.id)] = {
        **prev_entry,
        "c": c,
        "p": p,
        "u": u,
        "weight": new_w,
        "is_manual": True,
    }
    sh_json["_v23_rubric"] = rubric
    sh_json[sh.slug] = new_w
    config.stakeholder_weights = sh_json
    db.commit()

    scores = recalculate_assessment_scores(db, assessment_period_id)
    log_audit_event(
        db=db,
        action_type="UPDATE_CPU_RUBRIC_WEIGHT",
        entity_type="Stakeholder",
        actor=actor,
        role=role,
        company_id=sh.company_id,
        assessment_period_id=assessment_period_id,
        entity_id=sh.id,
        before_state=before,
        after_state={"c": c, "p": p, "u": u, "weight": new_w, "scores": scores},
        justification=justification or f"Updated (C,P,U) rubric to ({c},{p},{u}) -> W(s)={new_w}",
    )
    return get_v23_rubric_and_confidence_report(db, assessment_period_id)


def reset_rubric_to_v23_defaults(
    db: Session,
    assessment_period_id: int,
    actor: str,
    role: str,
    stakeholder_id: Optional[int] = None,
) -> Dict[str, Any]:
    """Restore (C, P, U) tuples & criticality weights to v2.3.0 textbook defaults."""
    catalog = load_catalog()
    stakeholders = (
        db.query(Stakeholder)
        .filter(Stakeholder.assessment_period_id == assessment_period_id)
        .all()
    )
    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == assessment_period_id)
        .first()
    )
    if not config:
        config = ScoringConfiguration(assessment_period_id=assessment_period_id)
        db.add(config)
        db.flush()

    sh_json = dict(config.stakeholder_weights or {})
    rubric = dict(sh_json.get("_v23_rubric") or {})

    for sh in stakeholders:
        if stakeholder_id is not None and sh.id != stakeholder_id:
            continue
        c_def = _resolve_catalog_def_for_stakeholder(sh, catalog)
        def_cpu = c_def["default_cpu"]
        def_w = compute_rubric_weight(def_cpu["c"], def_cpu["p"], def_cpu["u"])
        sh.importance_weight = def_w
        rubric[str(sh.id)] = {
            **dict(rubric.get(str(sh.id)) or {}),
            "c": def_cpu["c"],
            "p": def_cpu["p"],
            "u": def_cpu["u"],
            "weight": def_w,
            "default_weight": def_w,
            "is_manual": False,
        }
        sh_json[sh.slug] = def_w

    sh_json["_v23_rubric"] = rubric
    config.stakeholder_weights = sh_json
    db.commit()

    scores = recalculate_assessment_scores(db, assessment_period_id)
    log_audit_event(
        db=db,
        action_type="RESET_CPU_RUBRIC_DEFAULTS",
        entity_type="ScoringConfiguration",
        actor=actor,
        role=role,
        assessment_period_id=assessment_period_id,
        entity_id=stakeholder_id or assessment_period_id,
        after_state={"recalculated_scores": scores},
        justification="Restored stakeholder (C, P, U) rubric weights to v2.3.0 textbook defaults",
    )
    return get_v23_rubric_and_confidence_report(db, assessment_period_id)


def update_human_gate_signoff(
    db: Session,
    assessment_period_id: int,
    gate_id: str,
    approved: bool,
    notes: str,
    actor: str,
    role: str,
) -> Dict[str, Any]:
    """Persist H1-H5 Human-in-the-Loop checkpoint sign-offs inside ScoringConfiguration."""
    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == assessment_period_id)
        .first()
    )
    if not config:
        config = ScoringConfiguration(assessment_period_id=assessment_period_id)
        db.add(config)
        db.flush()

    req_json = dict(config.requirement_weights or {})
    gates = dict(req_json.get("_h_gates") or {})
    gates[gate_id] = {
        **dict(gates.get(gate_id) or {}),
        "gate_id": gate_id,
        "approved": bool(approved),
        "approved_by": actor if approved else None,
        "notes": notes,
    }
    req_json["_h_gates"] = gates
    config.requirement_weights = req_json
    db.commit()

    log_audit_event(
        db=db,
        action_type="HUMAN_GATE_SIGNOFF",
        entity_type="HumanGate",
        actor=actor,
        role=role,
        assessment_period_id=assessment_period_id,
        after_state={"gate_id": gate_id, "approved": approved, "notes": notes},
        justification=notes or f"Updated human checkpoint {gate_id} -> approved={approved}",
    )
    return get_v23_rubric_and_confidence_report(db, assessment_period_id)
