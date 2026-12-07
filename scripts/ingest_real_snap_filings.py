#!/usr/bin/env python3
"""
Ingest genuine Snap Inc. FY2025 filings from data/snap_filings/ into a dedicated
Official SEC Filings & Policies assessment period, run live Groq v2.3.0 evaluation
on both Meta (Period #15) and Snap, mark Pinterest Period #4 as Mock / Sample Data,
and repackage clean backend/preseeded_database.db.gz for Vercel deployment.
"""

import gzip
import os
from pathlib import Path
import time

# Run SentenceTransformer offline if local weights cached, fallback to fast semantic hashing cleanly
os.environ.setdefault("HF_HUB_OFFLINE", "1")

from backend.config import BASE_DIR, RUNTIME_WRITABLE_DIR, settings
from backend.database import Base, SessionLocal, engine
from backend.models import AssessmentPeriod, Company, Document, DocumentChunk
from backend.routers.documents import _process_and_index_document
from backend.services.analysis_engine import run_v23_catalog_diagnostic_analysis
from backend.services.theory_engine import seed_v23_catalog_for_period

SNAP_DIR = BASE_DIR / "data" / "snap_filings"

# Explicitly skip misplaced Meta PDFs found in data/snap_filings/
SKIP_MISPLACED_FILES = {
    "Measures We_ve Put in Place to Fight Child Exploitation copy.pdf",
    "Regulatory and Other Transparency Reports.pdf",
}

SNAP_DOC_METADATA = [
    {
        "filename": "snap-20251231.pdf",
        "title": "Snap Inc. Form 10-K Annual Report (FY2025)",
        "category": "Annual Report / 10-K",
        "publication_date": "2026-02-05",
        "source_url": "https://investor.snap.com/financials/sec-filings",
    },
    {
        "filename": "EX-99.1.pdf",
        "title": "Snap Inc. Exhibit 99.1 Organizational Restructuring Disclosure",
        "category": "Annual Report / 10-K & Proxy",
        "publication_date": "2024-02-05",
        "source_url": "https://investor.snap.com/financials/sec-filings",
    },
    {
        "filename": "Terms of Service.pdf",
        "title": "Snap Inc. Terms of Service",
        "category": "Community Standards & Safety Policy",
        "publication_date": "2026-09-21",
        "source_url": "https://snap.com/terms",
    },
    {
        "filename": "Privacy Policy _ Snapchat Privacy.pdf",
        "title": "Snapchat Privacy Policy",
        "category": "Privacy & Data Protection Policy",
        "publication_date": "2026-09-21",
        "source_url": "https://values.snap.com/privacy/privacy-policy",
    },
    {
        "filename": "Teens _ Snapchat Privacy.pdf",
        "title": "Additional Protections for Teens on Snapchat",
        "category": "Privacy & Data Protection Policy",
        "publication_date": "2026-09-21",
        "source_url": "https://values.snap.com/privacy/privacy-for-teens",
    },
    {
        "filename": "Snapchat Transparency Report _ Snapchat Transparency.pdf",
        "title": "Snapchat H1 2026 Transparency Report",
        "category": "Transparency Report",
        "publication_date": "2026-10-27",
        "source_url": "https://values.snap.com/privacy/transparency",
    },
    {
        "filename": "Transparency Reports.pdf",
        "title": "Snap Transparency Hub Overview",
        "category": "Transparency Report",
        "publication_date": "2026-10-27",
        "source_url": "https://values.snap.com/privacy/transparency",
    },
    {
        "filename": "Snap_s Commitment to Human Rights _ Community Guidelines Explainer.pdf",
        "title": "Snap Commitment to Human Rights & Community Guidelines Explainer",
        "category": "Community Standards & Safety Policy",
        "publication_date": "2026-09-01",
        "source_url": "https://values.snap.com/safety/safety-center",
    },
    {
        "filename": "Snap Advertising Policies.pdf",
        "title": "Snap Advertising & Commercial Policies",
        "category": "Advertising & Brand Safety Policy",
        "publication_date": "2026-01-15",
        "source_url": "https://snap.com/ad-policies",
    },
    {
        "filename": "Creator Monetization Policy.pdf",
        "title": "Snapchat Creator Monetization Policy",
        "category": "Creator Monetization Policy",
        "publication_date": "2026-01-15",
        "source_url": "https://snap.com/creator-monetization-policy",
    },
]


def restore_clean_baseline_if_needed() -> None:
    """Restore preseeded_database.db.gz into alignment_analyzer.db to strip test periods before adding Snap."""
    db_path = RUNTIME_WRITABLE_DIR / "alignment_analyzer.db"
    preseeded_gz = BASE_DIR / "backend" / "preseeded_database.db.gz"
    if preseeded_gz.exists():
        with gzip.open(preseeded_gz, "rb") as f_in, open(db_path, "wb") as f_out:
            f_out.write(f_in.read())
    Base.metadata.create_all(bind=engine)


def run_snap_and_v23_pipeline() -> None:
    restore_clean_baseline_if_needed()
    print(f"[*] Groq Model: {settings.llm_model} | Key configured: {bool(settings.groq_api_key)}")

    with SessionLocal() as db:
        snap = db.query(Company).filter(Company.ticker == "SNAP").first()
        meta = db.query(Company).filter(Company.ticker == "META").first()
        pins = db.query(Company).filter(Company.ticker == "PINS").first()

        if not snap or not meta:
            raise RuntimeError("Expected META and SNAP companies in database.")

        # Explicitly mark Pinterest Period #4 as Mock / Sample Data
        if pins:
            for p in db.query(AssessmentPeriod).filter(AssessmentPeriod.company_id == pins.id).all():
                if "Mock" not in p.title:
                    p.title = "FY2025 Benchmark [Mock / Sample Data]"
            db.commit()
            print("[+] Updated Pinterest period title to indicate Mock / Sample Data.")

        # Create or reuse Snap Official Filings period
        snap_title = "FY2025 Comprehensive Assessment [Official SEC Filings & Policies]"
        snap_period = (
            db.query(AssessmentPeriod)
            .filter(AssessmentPeriod.company_id == snap.id, AssessmentPeriod.title == snap_title)
            .first()
        )
        if not snap_period:
            snap_period = AssessmentPeriod(
                company_id=snap.id,
                title=snap_title,
                fiscal_year="FY2025",
                start_date="2025-01-01",
                end_date="2025-12-31",
                status="draft",
                created_by="Snap SEC Filings Pipeline",
            )
            db.add(snap_period)
            db.flush()
            db.commit()
        seed_v23_catalog_for_period(db, snap_period)
        print(f"[*] Snap Official Period ID={snap_period.id}: '{snap_period.title}'")

        settings.upload_dir.mkdir(parents=True, exist_ok=True)
        existing_titles = {
            d.title
            for d in db.query(Document).filter(Document.assessment_period_id == snap_period.id).all()
        }

        for idx, item in enumerate(SNAP_DOC_METADATA, start=1):
            fname = item["filename"]
            if fname in SKIP_MISPLACED_FILES:
                print(f"    [SKIP misplaced Meta file] {fname}")
                continue
            fpath = SNAP_DIR / fname
            if not fpath.exists():
                print(f"    [MISSING] {fname}")
                continue
            if item["title"] in existing_titles:
                cnt = (
                    db.query(DocumentChunk)
                    .join(Document, Document.id == DocumentChunk.document_id)
                    .filter(Document.assessment_period_id == snap_period.id, Document.title == item["title"])
                    .count()
                )
                print(f"    [{idx}/{len(SNAP_DOC_METADATA)}] [EXISTS] {item['title']} ({cnt} chunks)")
                continue

            file_bytes = fpath.read_bytes()
            safe_fname = f"doc_{snap.id}_{snap_period.id}_{fname.replace('/', '_')}"
            save_path = settings.upload_dir / safe_fname
            save_path.write_bytes(file_bytes)

            doc = Document(
                company_id=snap.id,
                assessment_period_id=snap_period.id,
                title=item["title"],
                category=item["category"],
                financial_year="FY2025",
                publication_date=item["publication_date"],
                source_url=item["source_url"],
                file_type="PDF",
                file_path=str(save_path),
                file_size=len(file_bytes),
                version="1.0",
                processing_status="processing",
                uploader="Snap SEC Batch Ingest",
            )
            db.add(doc)
            db.commit()
            db.refresh(doc)

            t0 = time.perf_counter()
            doc = _process_and_index_document(db, doc, file_bytes)
            cnt = db.query(DocumentChunk).filter(DocumentChunk.document_id == doc.id).count()
            print(f"    [{idx}/{len(SNAP_DOC_METADATA)}] [DONE] {item['title']} -> {cnt} chunks ({time.perf_counter()-t0:.2f}s)")

        # Run live Groq v2.3.0 Catalog Analysis on Snap Official Period
        print(f"\n[*] Running v2.3.0 Groq ({settings.llm_model}) Analysis on Snap Period #{snap_period.id}...")
        t0 = time.perf_counter()
        snap_res = run_v23_catalog_diagnostic_analysis(db, snap_period.id, use_two_model_check=True)
        print(
            f"[+] Snap v2.3.0 Complete in {time.perf_counter()-t0:.2f}s | "
            f"Score={snap_res['scores']['overall_alignment_score']}% | "
            f"Coverage={snap_res['scores']['evidence_coverage_pct']}% | "
            f"Evidence={snap_res['evidence_extracted']} | "
            f"Disagreements={snap_res['disagreements_flagged']}"
        )

        # Upgrade Meta Period #15 (19 PDFs, 896 chunks) to v2.3.0 Catalog Analysis via Live Groq
        meta_period = db.query(AssessmentPeriod).filter(AssessmentPeriod.id == 15).first()
        if meta_period:
            print(f"\n[*] Running v2.3.0 Groq ({settings.llm_model}) Analysis on Meta Period #15...")
            seed_v23_catalog_for_period(db, meta_period)
            t0 = time.perf_counter()
            meta_res = run_v23_catalog_diagnostic_analysis(db, meta_period.id, use_two_model_check=True)
            print(
                f"[+] Meta v2.3.0 Complete in {time.perf_counter()-t0:.2f}s | "
                f"Score={meta_res['scores']['overall_alignment_score']}% | "
                f"Coverage={meta_res['scores']['evidence_coverage_pct']}% | "
                f"Evidence={meta_res['evidence_extracted']} | "
                f"Disagreements={meta_res['disagreements_flagged']}"
            )

    # Repackage clean DB to backend/preseeded_database.db.gz
    db_path = RUNTIME_WRITABLE_DIR / "alignment_analyzer.db"
    preseeded_gz = BASE_DIR / "backend" / "preseeded_database.db.gz"
    with open(db_path, "rb") as f_in, gzip.open(preseeded_gz, "wb", compresslevel=9) as f_out:
        f_out.write(f_in.read())
    size_kb = preseeded_gz.stat().st_size / 1024.0
    print(f"\n[+] Repackaged clean DB -> {preseeded_gz} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    run_snap_and_v23_pipeline()
