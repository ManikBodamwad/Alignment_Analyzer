"""
Theory-Grounded Stakeholder Salience & Requirement Materiality Weighting Engine.

Academic Foundations:
1. Mitchell, R. K., Agle, B. R., & Wood, D. J. (1997). "Toward a Theory of Stakeholder Identification
   and Salience: Defining the Principle of Who and What Really Counts." Academy of Management Review.
   Computes Power (P), Legitimacy (L), and Urgency (U) scores (1.0 - 5.0) calibrated from analyzed documents:
   - Salience Score S_s = alpha_P * P_s + alpha_L * L_s + alpha_U * U_s
   - Default Weight W_s = clamp(0.5 + ((S_s - 1.0) / 4.0) * 1.5, 0.50, 2.00)
2. Mendelow (1991) Power-Interest Matrix & Freeman (1984) Stakeholder Theory.
3. GRI / SASB Double Materiality & Galbraith Star Model (1977) / Nadler-Tushman Congruence Model (1980)
   for parameter/expectation requirement weights:
   - W_r = clamp(0.80 + 0.45 * M_reg + 0.40 * M_scope + 0.35 * M_ev, 0.80, 2.00)

All weights can be manually overridden by evaluators, while preserving theoretical defaults and full auditability.
"""

from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from backend.models import (
    AlignmentAssessment,
    AssessmentPeriod,
    Document,
    DocumentChunk,
    EvidenceRecord,
    ScoringConfiguration,
    Stakeholder,
    StakeholderConflict,
    StakeholderExpectation,
)
from backend.services.scoring_engine import recalculate_assessment_scores

DEFAULT_ALPHA_POWER = 0.40
DEFAULT_ALPHA_LEGITIMACY = 0.30
DEFAULT_ALPHA_URGENCY = 0.30

# Base institutional priors (1.0 - 5.0 scale) derived from Mitchell, Agle & Wood (1997) & corporate governance theory.
# Post-document empirical evidence dynamically adjusts each attribute within bounded ranges.
STAKEHOLDER_THEORY_PRIORS: Dict[str, Dict[str, Any]] = {
    "users": {
        "power": 3.5,
        "legitimacy": 4.4,
        "urgency": 4.1,
        "mendelow_quadrant": "Keep Satisfied / Key Player",
        "prior_rationale": "High network-effect dependency and growing consumer-protection urgency make user trust foundational to platform legitimacy.",
    },
    "regulators": {
        "power": 4.7,
        "legitimacy": 4.8,
        "urgency": 4.4,
        "mendelow_quadrant": "Key Player (Statutory Authority)",
        "prior_rationale": "Statutory enforcement, binding consent decrees (FTC/GDPR/DSA), and monetary penalty authority grant Definitive salience.",
    },
    "shareholders": {
        "power": 4.3,
        "legitimacy": 4.5,
        "urgency": 3.7,
        "mendelow_quadrant": "Key Player (Fiduciary Capital)",
        "prior_rationale": "Capital allocation power and statutory fiduciary ownership rights establish Dominant/Definitive corporate governance salience.",
    },
    "advertisers": {
        "power": 4.0,
        "legitimacy": 3.8,
        "urgency": 3.5,
        "mendelow_quadrant": "Key Player (Revenue Concentration)",
        "prior_rationale": "Primary commercial revenue funding confers high utilitarian resource power under Pfeffer & Salancik resource dependence.",
    },
    "employees": {
        "power": 2.9,
        "legitimacy": 4.3,
        "urgency": 3.5,
        "mendelow_quadrant": "Keep Informed / Operational Core",
        "prior_rationale": "Operational knowledge workers hold strong moral/contractual legitimacy and operational execution urgency.",
    },
    "board_of_directors": {
        "power": 4.5,
        "legitimacy": 4.8,
        "urgency": 3.6,
        "mendelow_quadrant": "Key Player (Fiduciary Oversight)",
        "prior_rationale": "Apex corporate charter authority under Delaware law and SEC/SOX audit committee mandates.",
    },
    "executive_leadership": {
        "power": 4.6,
        "legitimacy": 4.1,
        "urgency": 3.9,
        "mendelow_quadrant": "Key Player (Decision Authority)",
        "prior_rationale": "Direct resource-allocation control and strategic execution mandate across product and compliance divisions.",
    },
    "creators": {
        "power": 2.7,
        "legitimacy": 3.6,
        "urgency": 3.2,
        "mendelow_quadrant": "Keep Informed (Ecosystem Supply)",
        "prior_rationale": "Content supply ecosystem partners with contractual revenue-share legitimacy and moderate bargaining leverage.",
    },
    "society": {
        "power": 2.4,
        "legitimacy": 3.9,
        "urgency": 3.6,
        "mendelow_quadrant": "Dependent Stakeholder (ESG)",
        "prior_rationale": "Broad societal externalities (youth wellbeing, civic integrity) yield high normative legitimacy & rising public urgency.",
    },
    "business_partners": {
        "power": 2.6,
        "legitimacy": 3.3,
        "urgency": 2.6,
        "mendelow_quadrant": "Monitor / Selective Engagement",
        "prior_rationale": "Platform API, distribution, and cloud infrastructure suppliers with bilateral contractual standing.",
    },
}

STAKEHOLDER_DOC_KEYWORDS: Dict[str, List[str]] = {
    "users": ["user", "consumer", "privacy", "teen", "youth", "safety", "encryption", "personal data"],
    "advertisers": ["advertiser", "advertising", "brand safety", "targeting", "merchant", "ad load", "monetization"],
    "employees": ["employee", "workforce", "headcount", "layoff", "restructuring", "compensation", "retention"],
    "regulators": ["regulator", "ftc", "gdpr", "dsa", "european commission", "consent", "fine", "enforcement", "compliance"],
    "shareholders": ["shareholder", "investor", "dual-class", "voting", "class b", "stockholder", "capital", "fiduciary"],
    "creators": ["creator", "publisher", "revenue share", "monetization", "payout", "reels", "spotlight"],
    "executive_leadership": ["ceo", "executive", "chief", "senior management", "leadership", "founder"],
    "board_of_directors": ["board of directors", "audit committee", "independent director", "risk committee", "charter"],
    "business_partners": ["partner", "supplier", "vendor", "developer", "api", "app store", "third-party"],
    "society": ["society", "community", "mental health", "misinformation", "wellbeing", "ethical ai", "sustainability"],
}

REGULATORY_MATERIALITY_KEYWORDS = (
    "privacy", "safety", "youth", "teen", "regulatory", "compliance", "audit",
    "board", "fiduciary", "voting", "consent", "ftc", "dsa", "gdpr", "escalation", "risk",
)


def _clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


def _normalize_alphas(
    alpha_power: float, alpha_legitimacy: float, alpha_urgency: float
) -> Tuple[float, float, float]:
    ap = max(0.0, float(alpha_power))
    al = max(0.0, float(alpha_legitimacy))
    au = max(0.0, float(alpha_urgency))
    total = ap + al + au
    if total <= 0:
        return DEFAULT_ALPHA_POWER, DEFAULT_ALPHA_LEGITIMACY, DEFAULT_ALPHA_URGENCY
    return round(ap / total, 4), round(al / total, 4), round(au / total, 4)


def classify_mitchell_salience(power: float, legitimacy: float, urgency: float) -> str:
    """Classify stakeholder into Mitchell, Agle & Wood (1997) 7 salience types using >= 3.5 threshold."""
    hp = power >= 3.5
    hl = legitimacy >= 3.5
    hu = urgency >= 3.5
    if hp and hl and hu:
        return "Definitive"
    if hp and hl:
        return "Dominant"
    if hl and hu:
        return "Dependent"
    if hp and hu:
        return "Dangerous"
    if hp:
        return "Dormant"
    if hl:
        return "Discretionary"
    if hu:
        return "Demanding"
    return "Latent"


def compute_theory_weights_for_period(
    db: Session,
    assessment_period_id: int,
    alpha_power: float = DEFAULT_ALPHA_POWER,
    alpha_legitimacy: float = DEFAULT_ALPHA_LEGITIMACY,
    alpha_urgency: float = DEFAULT_ALPHA_URGENCY,
    custom_attributes: Optional[Dict[str, Dict[str, float]]] = None,
) -> Dict[str, Any]:
    """
    Derive theory-grounded default stakeholder & expectation weights from analyzed documents.
    Does not mutate database weights; returns structured calculations and metadata.
    """
    ap, al, au = _normalize_alphas(alpha_power, alpha_legitimacy, alpha_urgency)
    custom_attributes = custom_attributes or {}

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
    evidence_records = (
        db.query(EvidenceRecord)
        .filter(EvidenceRecord.assessment_period_id == assessment_period_id)
        .all()
    )
    assessments = (
        db.query(AlignmentAssessment)
        .filter(AlignmentAssessment.assessment_period_id == assessment_period_id)
        .all()
    )
    conflicts = (
        db.query(StakeholderConflict)
        .filter(StakeholderConflict.assessment_period_id == assessment_period_id)
        .all()
    )
    chunks = (
        db.query(DocumentChunk)
        .filter(DocumentChunk.assessment_period_id == assessment_period_id)
        .all()
    )
    docs_count = (
        db.query(Document)
        .filter(
            Document.assessment_period_id == assessment_period_id,
            Document.is_archived == False,  # noqa: E712
            Document.processing_status == "completed",
        )
        .count()
    )

    total_chunks = max(1, len(chunks))
    chunk_texts_lower = [(c.section_heading + " " + c.content).lower() for c in chunks]

    stakeholder_details: List[Dict[str, Any]] = []
    stakeholder_meta_map: Dict[str, Any] = {}

    for sh in stakeholders:
        prior = STAKEHOLDER_THEORY_PRIORS.get(
            sh.slug,
            {
                "power": 3.0,
                "legitimacy": 3.5,
                "urgency": 3.0,
                "mendelow_quadrant": "Balanced Stakeholder",
                "prior_rationale": "Standard stakeholder entity baseline under Freeman (1984) & Mitchell et al. (1997).",
            },
        )

        sh_evs = [e for e in evidence_records if e.stakeholder_id == sh.id]
        sh_aas = [a for a in assessments if a.stakeholder_id == sh.id]
        sh_conflicts = [
            c
            for c in conflicts
            if c.stakeholder_a_id == sh.id
            or c.stakeholder_b_id == sh.id
            or sh.name.lower() in (c.stakeholder_a_name + " " + c.stakeholder_b_name).lower()
        ]

        fact_count = sum(1 for e in sh_evs if e.evidence_classification == "FACT")
        third_party_count = sum(
            1 for e in sh_evs if e.evidence_classification == "THIRD_PARTY_CLAIM"
        )
        contradictory_count = sum(1 for e in sh_evs if e.is_contradictory)
        misaligned_count = sum(
            1 for a in sh_aas if a.classification == "Potential Misalignment"
        )
        partial_count = sum(
            1 for a in sh_aas if a.classification == "Partial Alignment"
        )

        kws = STAKEHOLDER_DOC_KEYWORDS.get(sh.slug, [sh.name.lower().split()[0]])
        chunk_mentions = sum(
            1 for txt in chunk_texts_lower if any(kw in txt for kw in kws)
        )
        mention_rate = chunk_mentions / total_chunks if chunks else 0.0

        # Empirical adjustments calibrated from analyzed documents (bounded [-0.30, +0.65])
        power_adj = min(0.45, 0.25 * mention_rate + 0.08 * min(3, third_party_count))
        legitimacy_adj = min(0.40, 0.06 * min(4, fact_count) + 0.05 * min(3, len(sh_evs)))
        urgency_adj = min(
            0.65,
            0.18 * min(2, misaligned_count)
            + 0.12 * min(2, contradictory_count)
            + 0.08 * min(2, len(sh_conflicts))
            + 0.04 * min(2, partial_count),
        )

        # Allow per-stakeholder attribute customization if passed by user
        override_attrs = custom_attributes.get(str(sh.id)) or custom_attributes.get(sh.slug) or {}
        if "power" in override_attrs:
            power = round(_clamp(float(override_attrs["power"]), 1.0, 5.0), 2)
        else:
            power = round(_clamp(float(prior["power"]) + power_adj, 1.0, 5.0), 2)

        if "legitimacy" in override_attrs:
            legitimacy = round(_clamp(float(override_attrs["legitimacy"]), 1.0, 5.0), 2)
        else:
            legitimacy = round(_clamp(float(prior["legitimacy"]) + legitimacy_adj, 1.0, 5.0), 2)

        if "urgency" in override_attrs:
            urgency = round(_clamp(float(override_attrs["urgency"]), 1.0, 5.0), 2)
        else:
            urgency = round(_clamp(float(prior["urgency"]) + urgency_adj, 1.0, 5.0), 2)

        salience_score = round(ap * power + al * legitimacy + au * urgency, 2)
        theory_default_weight = round(
            _clamp(0.50 + ((salience_score - 1.0) / 4.0) * 1.50, 0.50, 2.00), 2
        )
        salience_class = classify_mitchell_salience(power, legitimacy, urgency)

        empirical_drivers = (
            f"{len(sh_evs)} evidence citations ({fact_count} FACT, {third_party_count} 3P, "
            f"{contradictory_count} contradictory), {chunk_mentions}/{len(chunks)} chunks matched, "
            f"{misaligned_count} misalignments, {len(sh_conflicts)} conflicts."
        )

        entry = {
            "stakeholder_id": sh.id,
            "slug": sh.slug,
            "name": sh.name,
            "category": sh.category,
            "power": power,
            "legitimacy": legitimacy,
            "urgency": urgency,
            "base_power": float(prior["power"]),
            "base_legitimacy": float(prior["legitimacy"]),
            "base_urgency": float(prior["urgency"]),
            "salience_score": salience_score,
            "salience_class": salience_class,
            "mendelow_quadrant": prior["mendelow_quadrant"],
            "theory_default_weight": theory_default_weight,
            "prior_rationale": prior["prior_rationale"],
            "empirical_drivers": empirical_drivers,
            "metrics": {
                "evidence_count": len(sh_evs),
                "fact_count": fact_count,
                "third_party_count": third_party_count,
                "contradictory_count": contradictory_count,
                "misaligned_count": misaligned_count,
                "conflict_count": len(sh_conflicts),
                "chunk_mention_rate": round(mention_rate * 100.0, 1),
            },
        }
        stakeholder_details.append(entry)
        stakeholder_meta_map[str(sh.id)] = entry

    # Requirement-level GRI/SASB Double Materiality & Galbraith Congruence Weights
    requirement_details: List[Dict[str, Any]] = []
    requirement_meta_map: Dict[str, Any] = {}

    for exp in expectations:
        exp_evs = [e for e in evidence_records if e.expectation_id == exp.id]
        text_blob = (exp.title + " " + exp.description).lower()
        kw_hits = sum(1 for kw in REGULATORY_MATERIALITY_KEYWORDS if kw in text_blob)
        has_3p_or_fact = any(
            e.evidence_classification in {"THIRD_PARTY_CLAIM", "FACT"} for e in exp_evs
        )
        m_reg = round(
            _clamp(0.25 + 0.15 * min(4, kw_hits) + (0.20 if has_3p_or_fact else 0.0), 0.0, 1.0),
            2,
        )
        dim_count = len(exp.mapped_dimension_codes or [])
        m_scope = round(_clamp(dim_count / 3.0, 0.25, 1.0), 2)
        contra = sum(1 for e in exp_evs if e.is_contradictory)
        m_ev = round(_clamp((len(exp_evs) + 0.5 * contra) / 4.0, 0.0, 1.0), 2)

        req_default_weight = round(
            _clamp(0.80 + 0.45 * m_reg + 0.40 * m_scope + 0.35 * m_ev, 0.80, 2.00), 2
        )

        req_entry = {
            "expectation_id": exp.id,
            "stakeholder_id": exp.stakeholder_id,
            "title": exp.title,
            "materiality_regulatory": m_reg,
            "structural_scope": m_scope,
            "documentary_scrutiny": m_ev,
            "theory_default_weight": req_default_weight,
        }
        requirement_details.append(req_entry)
        requirement_meta_map[str(exp.id)] = req_entry

    return {
        "assessment_period_id": assessment_period_id,
        "documents_analyzed": docs_count,
        "chunks_analyzed": len(chunks),
        "coefficients": {
            "alpha_power": ap,
            "alpha_legitimacy": al,
            "alpha_urgency": au,
        },
        "stakeholders": stakeholder_details,
        "stakeholder_map": stakeholder_meta_map,
        "requirements": requirement_details,
        "requirement_map": requirement_meta_map,
    }


def apply_theory_weights(
    db: Session,
    assessment_period_id: int,
    preserve_manual_overrides: bool = True,
    alpha_power: Optional[float] = None,
    alpha_legitimacy: Optional[float] = None,
    alpha_urgency: Optional[float] = None,
    custom_attributes: Optional[Dict[str, Dict[str, float]]] = None,
    reset_stakeholder_id: Optional[int] = None,
) -> Dict[str, Any]:
    """
    Compute post-document theory weights and apply them to Stakeholders & Expectations.
    Preserves manual evaluator overrides unless reset explicitly.
    """
    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == assessment_period_id)
        .first()
    )
    if not config:
        config = ScoringConfiguration(assessment_period_id=assessment_period_id)
        db.add(config)
        db.flush()

    existing_sh_json = dict(config.stakeholder_weights or {})
    existing_req_json = dict(config.requirement_weights or {})
    existing_meta = dict(existing_sh_json.get("_theory_meta") or {})
    existing_coeffs = dict(existing_meta.get("coefficients") or {})
    existing_overrides = dict(existing_meta.get("manual_overrides") or {})
    existing_custom_attrs = dict(existing_meta.get("custom_attributes") or {})

    if custom_attributes:
        for k, v in custom_attributes.items():
            existing_custom_attrs[str(k)] = v

    ap = alpha_power if alpha_power is not None else existing_coeffs.get("alpha_power", DEFAULT_ALPHA_POWER)
    al = alpha_legitimacy if alpha_legitimacy is not None else existing_coeffs.get("alpha_legitimacy", DEFAULT_ALPHA_LEGITIMACY)
    au = alpha_urgency if alpha_urgency is not None else existing_coeffs.get("alpha_urgency", DEFAULT_ALPHA_URGENCY)

    computed = compute_theory_weights_for_period(
        db=db,
        assessment_period_id=assessment_period_id,
        alpha_power=ap,
        alpha_legitimacy=al,
        alpha_urgency=au,
        custom_attributes=existing_custom_attrs,
    )

    stakeholders = (
        db.query(Stakeholder)
        .filter(Stakeholder.assessment_period_id == assessment_period_id)
        .all()
    )
    expectations = (
        db.query(StakeholderExpectation)
        .filter(StakeholderExpectation.assessment_period_id == assessment_period_id)
        .all()
    )

    req_overrides = dict((existing_req_json.get("_theory_meta") or {}).get("manual_overrides") or {})

    if not preserve_manual_overrides:
        if reset_stakeholder_id is not None:
            existing_overrides.pop(str(reset_stakeholder_id), None)
            existing_custom_attrs.pop(str(reset_stakeholder_id), None)
            # Also recompute cleanly for that stakeholder without custom_attributes
            computed = compute_theory_weights_for_period(
                db=db,
                assessment_period_id=assessment_period_id,
                alpha_power=ap,
                alpha_legitimacy=al,
                alpha_urgency=au,
                custom_attributes=existing_custom_attrs,
            )
        else:
            existing_overrides = {}
            req_overrides = {}
            existing_custom_attrs = {}
            computed = compute_theory_weights_for_period(
                db=db,
                assessment_period_id=assessment_period_id,
                alpha_power=ap,
                alpha_legitimacy=al,
                alpha_urgency=au,
                custom_attributes={},
            )

    for sh in stakeholders:
        if reset_stakeholder_id is not None and sh.id != reset_stakeholder_id and preserve_manual_overrides is False:
            continue
        meta = computed["stakeholder_map"].get(str(sh.id))
        if not meta:
            continue
        is_manual = bool(existing_overrides.get(str(sh.id), False))
        if not is_manual or not preserve_manual_overrides:
            sh.importance_weight = float(meta["theory_default_weight"])
            existing_overrides[str(sh.id)] = False
        existing_sh_json[sh.slug] = float(sh.importance_weight)

    for exp in expectations:
        if reset_stakeholder_id is not None and exp.stakeholder_id != reset_stakeholder_id and preserve_manual_overrides is False:
            continue
        rmeta = computed["requirement_map"].get(str(exp.id))
        if not rmeta:
            continue
        is_manual_req = bool(req_overrides.get(str(exp.id), False))
        if not is_manual_req or not preserve_manual_overrides:
            exp.requirement_weight = float(rmeta["theory_default_weight"])
            req_overrides[str(exp.id)] = False
        existing_req_json[str(exp.id)] = float(exp.requirement_weight)

    existing_sh_json["_theory_meta"] = {
        "coefficients": computed["coefficients"],
        "custom_attributes": existing_custom_attrs,
        "manual_overrides": existing_overrides,
        "stakeholders": computed["stakeholder_map"],
    }
    existing_req_json["_theory_meta"] = {
        "manual_overrides": req_overrides,
        "requirements": computed["requirement_map"],
    }

    config.stakeholder_weights = existing_sh_json
    config.requirement_weights = existing_req_json
    db.commit()

    scores = recalculate_assessment_scores(db, assessment_period_id)
    return {
        "recalculated_scores": scores,
        "methodology": get_scoring_methodology_report(db, assessment_period_id),
    }


def mark_stakeholder_manual_override(
    db: Session,
    assessment_period_id: int,
    stakeholder_id: int,
    new_weight: float,
) -> None:
    """Record in ScoringConfiguration that this stakeholder weight was manually customized."""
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
    meta = dict(sh_json.get("_theory_meta") or {})
    overrides = dict(meta.get("manual_overrides") or {})
    overrides[str(stakeholder_id)] = True
    meta["manual_overrides"] = overrides
    sh_json["_theory_meta"] = meta
    sh = db.query(Stakeholder).filter(Stakeholder.id == stakeholder_id).first()
    if sh:
        sh_json[sh.slug] = float(new_weight)
    config.stakeholder_weights = sh_json
    db.commit()


def mark_expectation_manual_override(
    db: Session,
    assessment_period_id: int,
    expectation_id: int,
    new_weight: float,
) -> None:
    """Record in ScoringConfiguration that an expectation requirement weight was manually customized."""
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
    meta = dict(req_json.get("_theory_meta") or {})
    overrides = dict(meta.get("manual_overrides") or {})
    overrides[str(expectation_id)] = True
    meta["manual_overrides"] = overrides
    req_json["_theory_meta"] = meta
    req_json[str(expectation_id)] = float(new_weight)
    config.requirement_weights = req_json
    db.commit()


def get_scoring_methodology_report(
    db: Session, assessment_period_id: int
) -> Dict[str, Any]:
    """
    Build the complete Scoring Methodology & Theory-Grounded Weighting Report
    for an assessment period, comparing active weights against computed theory defaults.
    """
    period = (
        db.query(AssessmentPeriod)
        .filter(AssessmentPeriod.id == assessment_period_id)
        .first()
    )
    if not period:
        raise ValueError(f"AssessmentPeriod {assessment_period_id} not found.")

    config = (
        db.query(ScoringConfiguration)
        .filter(ScoringConfiguration.assessment_period_id == assessment_period_id)
        .first()
    )
    sh_json = dict((config.stakeholder_weights if config else None) or {})
    req_json = dict((config.requirement_weights if config else None) or {})
    sh_meta = dict(sh_json.get("_theory_meta") or {})
    req_meta = dict(req_json.get("_theory_meta") or {})

    coeffs = dict(
        sh_meta.get("coefficients")
        or {
            "alpha_power": DEFAULT_ALPHA_POWER,
            "alpha_legitimacy": DEFAULT_ALPHA_LEGITIMACY,
            "alpha_urgency": DEFAULT_ALPHA_URGENCY,
        }
    )
    custom_attrs = dict(sh_meta.get("custom_attributes") or {})
    manual_sh_overrides = dict(sh_meta.get("manual_overrides") or {})
    manual_req_overrides = dict(req_meta.get("manual_overrides") or {})

    computed = compute_theory_weights_for_period(
        db=db,
        assessment_period_id=assessment_period_id,
        alpha_power=coeffs.get("alpha_power", DEFAULT_ALPHA_POWER),
        alpha_legitimacy=coeffs.get("alpha_legitimacy", DEFAULT_ALPHA_LEGITIMACY),
        alpha_urgency=coeffs.get("alpha_urgency", DEFAULT_ALPHA_URGENCY),
        custom_attributes=custom_attrs,
    )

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

    sh_rows: List[Dict[str, Any]] = []
    active_numerator = 0.0
    active_denominator = 0.0
    theory_numerator = 0.0
    theory_denominator = 0.0
    manual_override_count = 0

    for sh in stakeholders:
        c_row = computed["stakeholder_map"].get(str(sh.id), {})
        t_weight = float(c_row.get("theory_default_weight", 1.0))
        a_weight = round(float(sh.importance_weight), 2)
        delta = round(a_weight - t_weight, 2)
        is_manual = bool(manual_sh_overrides.get(str(sh.id), False)) or abs(delta) >= 0.05
        if is_manual:
            manual_override_count += 1

        if sh.alignment_score is not None:
            active_numerator += float(sh.alignment_score) * a_weight
            active_denominator += a_weight
            theory_numerator += float(sh.alignment_score) * t_weight
            theory_denominator += t_weight

        sh_rows.append(
            {
                **c_row,
                "active_weight": a_weight,
                "weight_delta": delta,
                "is_manual_override": is_manual,
                "alignment_score": sh.alignment_score,
                "evidence_coverage_pct": sh.evidence_coverage_pct,
                "weighted_contribution": round(
                    (float(sh.alignment_score) * a_weight) if sh.alignment_score is not None else 0.0,
                    2,
                ),
            }
        )

    sh_name_by_id = {sh.id: sh.name for sh in stakeholders}
    req_rows: List[Dict[str, Any]] = []
    for exp in expectations:
        rmeta = computed["requirement_map"].get(str(exp.id), {})
        t_rw = float(rmeta.get("theory_default_weight", 1.0))
        a_rw = round(float(exp.requirement_weight), 2)
        is_manual_r = bool(manual_req_overrides.get(str(exp.id), False)) or abs(a_rw - t_rw) >= 0.05
        req_rows.append(
            {
                **rmeta,
                "stakeholder_name": sh_name_by_id.get(exp.stakeholder_id, "Stakeholder"),
                "active_weight": a_rw,
                "weight_delta": round(a_rw - t_rw, 2),
                "is_manual_override": is_manual_r,
                "mapped_dimension_codes": exp.mapped_dimension_codes,
            }
        )

    recomputed_active = (
        round(active_numerator / active_denominator, 1) if active_denominator > 0 else None
    )
    theory_baseline = (
        round(theory_numerator / theory_denominator, 1) if theory_denominator > 0 else None
    )
    score_delta = (
        round(recomputed_active - theory_baseline, 2)
        if (recomputed_active is not None and theory_baseline is not None)
        else None
    )

    return {
        "assessment_period_id": assessment_period_id,
        "period_title": period.title,
        "documents_analyzed": computed["documents_analyzed"],
        "chunks_analyzed": computed["chunks_analyzed"],
        "theory_framework": {
            "primary_theory": "Mitchell, Agle & Wood (1997) Stakeholder Salience Model",
            "supporting_theories": [
                "Mendelow (1991) Power-Interest Matrix",
                "Freeman (1984) Normative & Instrumental Stakeholder Theory",
                "GRI / SASB Double Materiality & Galbraith Star Model (1977)",
            ],
            "stakeholder_formula": "S_s = alpha_P * P_s + alpha_L * L_s + alpha_U * U_s;  W_s^default = clamp(0.50 + ((S_s - 1.0) / 4.0) * 1.50, 0.50, 2.00)",
            "requirement_formula": "W_r^default = clamp(0.80 + 0.45 * M_reg + 0.40 * M_scope + 0.35 * M_ev, 0.80, 2.00)",
            "alignment_formula": "Overall Alignment % = Sum(Score_s * W_s) / Sum(W_s) for assessed stakeholders (Strong=4.0, Partial=3.0, Misaligned=1.0; Insufficient Evidence excluded)",
        },
        "coefficients": computed["coefficients"],
        "manual_override_count": manual_override_count,
        "score_decomposition": {
            "overall_alignment_score": period.overall_alignment_score,
            "recomputed_active_score": recomputed_active,
            "theory_baseline_score": theory_baseline,
            "score_delta_from_theory": score_delta,
            "active_numerator": round(active_numerator, 2),
            "active_denominator": round(active_denominator, 2),
            "evidence_coverage_pct": period.evidence_coverage_pct,
        },
        "stakeholders": sh_rows,
        "requirements": req_rows,
    }
