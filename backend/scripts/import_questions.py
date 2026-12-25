"""Bulk Question Bank Importer for ExamBattle (Thousands of MCQs).

Usage:
  SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... python3 backend/scripts/import_questions.py questions_pack.json

Input JSON format:
[
  {
    "subject_id": "polity",
    "exam_track": "ssc_gd",
    "language": "hinglish",
    "question_text": "...",
    "options": ["A", "B", "C", "D"],
    "correct_index": 0,
    "explanation": "...",
    "source_type": "verified",
    "source_ref": "NCERT Class 11 Ch 2",
    "is_verified": true
  }
]
"""
import hashlib, json, os, sys, urllib.request

def content_hash(row: dict) -> str:
    payload = f"{row['subject_id']}|{row['question_text'].strip().lower()}|{'|'.join(row['options'])}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()

def main():
    if len(sys.argv) < 2:
        print("Provide path to JSON questions file.")
        sys.exit(1)
    url = os.environ["SUPABASE_URL"].rstrip("/") + "/rest/v1/questions?on_conflict=content_hash"
    key = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
    with open(sys.argv[1], "r", encoding="utf-8") as f:
        rows = json.load(f)

    prepared = []
    for r in rows:
        if len(r.get("options", [])) != 4:
            continue
        r["content_hash"] = content_hash(r)
        prepared.append(r)

    batch_size = 250
    for i in range(0, len(prepared), batch_size):
        chunk = prepared[i:i+batch_size]
        req = urllib.request.Request(
            url,
            data=json.dumps(chunk).encode("utf-8"),
            method="POST",
            headers={
                "apikey": key,
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates,return=minimal"
            }
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            print(f"Uploaded batch {i//batch_size + 1}: HTTP {resp.status} ({len(chunk)} rows)")

if __name__ == "__main__":
    main()
