/**
 * TypeScript Interfaces for Stakeholder–Structure Alignment Analyzer
 */

export interface Company {
  id: number;
  name: string;
  ticker: string | null;
  industry: string;
  description: string | null;
  analysis_priorities: string[];
  created_at: string;
  updated_at: string;
}

export interface AssessmentPeriod {
  id: number;
  company_id: number;
  title: string;
  fiscal_year: string;
  start_date: string | null;
  end_date: string | null;
  status: string;
  is_locked: boolean;
  version: number;
  overall_alignment_score: number | null;
  evidence_coverage_pct: number;
  last_analyzed_at: string | null;
  created_by: string;
  created_at: string;
}

export interface AssessmentFullSummary {
  assessment: {
    id: number;
    company_id: number;
    company_name: string;
    company_ticker: string;
    company_priorities: string[];
    title: string;
    fiscal_year: string;
    status: string;
    is_locked: boolean;
    version: number;
    overall_alignment_score: number | null;
    evidence_coverage_pct: number;
    last_analyzed_at: string | null;
    created_at: string;
  };
  metrics: {
    documents_processed: number;
    total_documents: number;
    stakeholders_assessed: number;
    total_stakeholders: number;
    alignment_gaps_identified: number;
    potential_misalignments: number;
    partial_alignments: number;
    strong_alignments: number;
    insufficient_evidence_count: number;
    recommendations_count: number;
    conflicts_count: number;
    evidence_records_count: number;
    organizational_units_count: number;
  };
  dimensions_summary: {
    id: number;
    dimension_code: string;
    dimension_name: string;
    suitability_classification: string;
    evidence_count: number;
    confidence_level: string;
  }[];
}

export interface DocumentItem {
  id: number;
  company_id: number;
  assessment_period_id: number;
  title: string;
  category: string;
  financial_year: string;
  publication_date: string | null;
  source_url: string | null;
  upload_date: string;
  file_type: string;
  file_size: number;
  version: string;
  processing_status: string;
  uploader: string;
  error_message: string | null;
  prompt_injection_flag: boolean;
  is_archived: boolean;
  chunk_count: number;
}

export interface StakeholderExpectation {
  id: number;
  stakeholder_id: number;
  assessment_period_id: number;
  title: string;
  description: string;
  requirement_weight: number;
  priority_category: string;
  is_discovered_from_docs: boolean;
  mapped_dimension_codes: string[];
}

export interface StakeholderProfile {
  id: number;
  company_id: number;
  assessment_period_id: number;
  name: string;
  category: "Internal" | "External";
  slug: string;
  importance_weight: number;
  influence_level: string;
  dependence_level: string;
  key_interests: string[];
  concerns_and_risks: string[];
  relevant_policies: string[];
  potential_conflicts: string[];
  alignment_score: number | null;
  evidence_coverage_pct: number;
  expectations: StakeholderExpectation[];
  strong_count: number;
  partial_count: number;
  misalignment_count: number;
  insufficient_count: number;
}

export interface EvidenceRecord {
  id: number;
  company_id: number;
  assessment_period_id: number;
  document_id: number | null;
  chunk_id: number | null;
  stakeholder_id: number | null;
  expectation_id: number | null;
  organizational_dimension: string;
  extracted_statement: string;
  exact_quotation: string;
  document_name: string;
  page_number: number;
  section_heading: string;
  source_url: string | null;
  publication_date: string | null;
  financial_year: string | null;
  evidence_classification: "FACT" | "COMPANY_CLAIM" | "THIRD_PARTY_CLAIM" | "INFERENCE";
  confidence_level: string;
  quality_score: number;
  quality_breakdown: Record<string, number>;
  is_contradictory: boolean;
}

export interface AlignmentMatrixCell {
  id: number;
  stakeholder_id: number;
  stakeholder_name: string;
  stakeholder_category: string;
  expectation_id: number;
  expectation_title: string;
  expectation_description: string;
  is_discovered_from_docs: boolean;
  organizational_dimension: string;
  mapped_mechanisms: string[];
  classification: string;
  numeric_score: number | null;
  requirement_weight: number;
  rationale: string;
  root_cause_diagnosis: string[];
  evidence_ids: number[];
  evidence_records: EvidenceRecord[];
  evidence_quality_score: number;
  is_overridden: boolean;
  recommendations: RecommendationItem[];
}

export interface StakeholderConflict {
  id: number;
  assessment_period_id: number;
  stakeholder_a_id: number | null;
  stakeholder_b_id: number | null;
  stakeholder_a_name: string;
  stakeholder_b_name: string;
  conflicting_expectations: string;
  organizational_units_involved: string[];
  current_resolution_mechanisms: string;
  structural_weaknesses: string;
  recommended_governance_mechanism: string;
  severity: string;
  evidence_ids: number[];
}

export interface RecommendationItem {
  id: number;
  assessment_period_id: number;
  stakeholder_id: number | null;
  alignment_assessment_id: number | null;
  organizational_dimension: string;
  title: string;
  identified_issue: string;
  suggested_organizational_change: string;
  expected_benefit: string;
  priority: "Critical" | "High" | "Medium" | "Low";
  implementation_difficulty: string;
  possible_tradeoffs: string;
  status: "Proposed" | "Accepted" | "Rejected" | "Implemented";
  evidence_ids: number[];
}

export interface StakeholderSalienceDetail {
  stakeholder_id: number;
  slug: string;
  name: string;
  category: string;
  power: number;
  legitimacy: number;
  urgency: number;
  base_power: number;
  base_legitimacy: number;
  base_urgency: number;
  salience_score: number;
  salience_class: string;
  mendelow_quadrant: string;
  theory_default_weight: number;
  active_weight: number;
  weight_delta: number;
  is_manual_override: boolean;
  prior_rationale: string;
  empirical_drivers: string;
  alignment_score: number | null;
  evidence_coverage_pct: number;
  weighted_contribution: number;
  metrics: {
    evidence_count: number;
    fact_count: number;
    third_party_count: number;
    contradictory_count: number;
    misaligned_count: number;
    conflict_count: number;
    chunk_mention_rate: number;
  };
}

export interface RequirementMaterialityDetail {
  expectation_id: number;
  stakeholder_id: number;
  stakeholder_name: string;
  title: string;
  materiality_regulatory: number;
  structural_scope: number;
  documentary_scrutiny: number;
  theory_default_weight: number;
  active_weight: number;
  weight_delta: number;
  is_manual_override: boolean;
  mapped_dimension_codes: string[];
}

export interface ScoringMethodologyReport {
  assessment_period_id: number;
  period_title: string;
  documents_analyzed: number;
  chunks_analyzed: number;
  theory_framework: {
    primary_theory: string;
    supporting_theories: string[];
    stakeholder_formula: string;
    requirement_formula: string;
    alignment_formula: string;
  };
  coefficients: {
    alpha_power: number;
    alpha_legitimacy: number;
    alpha_urgency: number;
  };
  manual_override_count: number;
  score_decomposition: {
    overall_alignment_score: number | null;
    recomputed_active_score: number | null;
    theory_baseline_score: number | null;
    score_delta_from_theory: number | null;
    active_numerator: number;
    active_denominator: number;
    evidence_coverage_pct: number;
  };
  stakeholders: StakeholderSalienceDetail[];
  requirements: RequirementMaterialityDetail[];
}

export interface DemoAccuracyAuditReport {
  assessment_period_id: number;
  company_name: string;
  period_title: string;
  pipeline_stages: {
    step: string;
    title: string;
    subtitle: string;
    metrics: Record<string, any>;
    highlights: any[];
  }[];
  active_period_audit: {
    total_evidence_checked: number;
    verified_quotations_count: number;
    grounding_rate_pct: number;
    avg_match_ratio: number;
    max_formula_drift_pct: number;
    is_formula_exact: boolean;
    insufficient_evidence_excluded_pct: number;
    citation_backed_conclusions_pct: number;
    anti_greenwashing_compliance_pct: number;
    provenance_records: {
      evidence_id: number;
      classification: string;
      document_name: string;
      page_number: number;
      chunk_id: number | null;
      verified: boolean;
      match_ratio: number;
      quality_score: number;
      quotation_preview: string;
    }[];
  };
  benchmark_suite: {
    total_cases: number;
    passed_cases: number;
    failed_cases: number;
    accuracy_pct: number;
    precision_pct: number;
    recall_pct: number;
    f1_score_pct: number;
    confusion_matrix: { tp: number; tn: number; fp: number; fn: number };
    execution_time_ms: number;
    cases: {
      id: number;
      category: string;
      title: string;
      expected: string;
      actual: string;
      passed: boolean;
      latency_ms: number;
    }[];
  };
  v23_validation?: {
    v1_citations_grounded: boolean;
    v2_cohens_kappa: CohensKappaResult;
    v3_multi_company_catalog: boolean;
    v4_adversarial_passed: boolean;
    v5_run_stability: {
      deterministic_drift_pct: number;
      temperature: number;
      stage_cache_enabled: boolean;
      status: string;
    };
    v6_threshold_sensitivity: {
      active_threshold: number;
      score_at_threshold_1: number | null;
      score_at_threshold_2: number | null;
      delta_t1_to_t2: number;
      dropped_at_threshold_2: string[];
    };
  };
}

export interface CohensKappaResult {
  n_items: number;
  agreements?: number;
  observed_agreement: number;
  expected_agreement: number;
  cohens_kappa: number;
  meets_threshold_070: boolean;
}

export interface HumanGateItem {
  gate_id: string;
  title: string;
  layer: string;
  description: string;
  approved: boolean;
  approved_by?: string | null;
  notes?: string;
}

export interface V23StakeholderRubricRow {
  stakeholder_id: number;
  slug: string;
  name: string;
  category: string;
  tier: string;
  conditional: boolean;
  conditional_active: boolean;
  course_criterion: string;
  c: number;
  p: number;
  u: number;
  default_c: number;
  default_p: number;
  default_u: number;
  rubric_weight: number;
  default_weight: number;
  active_weight: number;
  is_manual: boolean;
  theoretical_rationale: string;
  alignment_score: number | null;
  evidence_coverage_pct: number;
  fact_share_pct: number;
  confidence_tier: "High" | "Medium" | "Low";
  assessed_count: number;
  applicable_count: number;
}

export interface V23RequirementRow {
  expectation_id: number;
  req_id: string;
  stakeholder_id: number;
  stakeholder_name: string;
  title: string;
  description: string;
  dimension_code: string;
  weight: number;
  criticality: string;
  is_discovered_from_docs: boolean;
  classification: string;
  numeric_score: number | null;
  confidence_tier: "High" | "Medium" | "Low";
  fact_share_pct: number;
  two_model_disagreement?: {
    primary_model: string;
    secondary_model: string;
    primary_classification: string;
    secondary_classification: string;
    agrees: boolean;
    reason: string;
  } | null;
  action_options?: {
    option_a: string;
    option_b: string;
    selected_option?: string | null;
  } | null;
}

export interface V23RubricReport {
  assessment_period_id: number;
  period_title: string;
  fiscal_year: string;
  catalog_version: string;
  is_theory_locked_catalog: boolean;
  provenance: {
    is_mock_data: boolean;
    provenance_badge: string;
    provenance_detail: string;
    completed_documents: number;
    indexed_chunks: number;
  };
  rubric_equation: string;
  manual_override_count: number;
  stakeholder_rubric: V23StakeholderRubricRow[];
  requirement_catalog: V23RequirementRow[];
  human_gates: HumanGateItem[];
  threshold_sensitivity: {
    active_threshold: number;
    score_at_threshold_1: number | null;
    score_at_threshold_2: number | null;
    delta_t1_to_t2: number;
    dropped_at_threshold_2: string[];
  };
  two_model_disagreements: V23RequirementRow[];
}

export interface AiUseLogEntry {
  timestamp: string;
  prompt_key: string;
  model: string;
  status: string;
  latency_ms: number;
  cache_hit: boolean;
  error_detail?: string;
}



