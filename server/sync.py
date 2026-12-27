from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, request

from .db import current_rev, get_db, next_rev

bp = Blueprint("sync", __name__)

COURSE_FIELDS = ("id", "name", "code", "color")
LECTURE_FIELDS = ("id", "course_id", "title", "week", "notes", "status")


def now_iso():
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


def normalize_course(record):
    return {
        "id": str(record.get("id", "")).strip(),
        "name": str(record.get("name", "")).strip()[: current_app.config["NAME_LIMIT"]],
        "code": str(record.get("code", "")).strip()[:40],
        "color": str(record.get("color", "mint")).strip()[:20] or "mint",
        "updated_at": str(record.get("updated_at", "")).strip() or now_iso(),
        "deleted": 1 if record.get("deleted") else 0,
    }


def normalize_lecture(record):
    status = str(record.get("status", "new")).strip()
    if status not in current_app.config["LECTURE_STATUSES"]:
        status = "new"
    try:
        week = int(record.get("week", 1))
    except (TypeError, ValueError):
        week = 1
    return {
        "id": str(record.get("id", "")).strip(),
        "course_id": str(record.get("course_id", "")).strip(),
        "title": str(record.get("title", "")).strip()[: current_app.config["TITLE_LIMIT"]],
        "week": max(1, min(week, 60)),
        "notes": str(record.get("notes", ""))[: current_app.config["NOTES_LIMIT"]],
        "status": status,
        "updated_at": str(record.get("updated_at", "")).strip() or now_iso(),
        "deleted": 1 if record.get("deleted") else 0,
    }


def row_to_course(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "code": row["code"],
        "color": row["color"],
        "updated_at": row["updated_at"],
        "rev": row["rev"],
        "deleted": bool(row["deleted"]),
    }


def row_to_lecture(row):
    return {
        "id": row["id"],
        "course_id": row["course_id"],
        "title": row["title"],
        "week": row["week"],
        "notes": row["notes"],
        "status": row["status"],
        "updated_at": row["updated_at"],
        "rev": row["rev"],
        "deleted": bool(row["deleted"]),
    }


def upsert(connection, table, record, fields):
    existing = connection.execute(
        f"SELECT * FROM {table} WHERE id = ?", (record["id"],)
    ).fetchone()
    if existing is not None and existing["updated_at"] >= record["updated_at"]:
        return row_to_course(existing) if table == "courses" else row_to_lecture(existing)
    rev = next_rev(connection)
    columns = ", ".join(fields + ("updated_at", "rev", "deleted"))
    placeholders = ", ".join("?" for _ in range(len(fields) + 3))
    values = tuple(record[field] for field in fields) + (
        record["updated_at"],
        rev,
        record["deleted"],
    )
    connection.execute(
        f"INSERT OR REPLACE INTO {table} ({columns}) VALUES ({placeholders})", values
    )
    saved = connection.execute(
        f"SELECT * FROM {table} WHERE id = ?", (record["id"],)
    ).fetchone()
    return row_to_course(saved) if table == "courses" else row_to_lecture(saved)


def changed_since(connection, table, since):
    rows = connection.execute(
        f"SELECT * FROM {table} WHERE rev > ? ORDER BY rev ASC", (since,)
    ).fetchall()
    if table == "courses":
        return [row_to_course(row) for row in rows]
    return [row_to_lecture(row) for row in rows]


def authorized():
    token = current_app.config["TOKEN"]
    if not token:
        return True
    return request.headers.get("X-Kashkool-Token", "") == token


@bp.post("/api/sync")
def sync():
    if not authorized():
        return jsonify({"error": "Bad or missing token."}), 401
    payload = request.get_json(silent=True) or {}
    try:
        since = int(payload.get("since", 0))
    except (TypeError, ValueError):
        since = 0
    since = max(0, since)

    courses = payload.get("courses") or []
    lectures = payload.get("lectures") or []
    limit = current_app.config["MAX_BATCH"]
    if len(courses) + len(lectures) > limit:
        return jsonify({"error": f"Send at most {limit} records per sync."}), 413

    connection = get_db()
    accepted_courses = []
    accepted_lectures = []
    for raw in courses:
        record = normalize_course(raw)
        if not record["id"] or not record["name"]:
            continue
        accepted_courses.append(upsert(connection, "courses", record, COURSE_FIELDS))
    for raw in lectures:
        record = normalize_lecture(raw)
        if not record["id"] or not record["title"] or not record["course_id"]:
            continue
        accepted_lectures.append(upsert(connection, "lectures", record, LECTURE_FIELDS))
    connection.commit()

    return jsonify(
        {
            "rev": current_rev(connection),
            "accepted": {"courses": accepted_courses, "lectures": accepted_lectures},
            "courses": changed_since(connection, "courses", since),
            "lectures": changed_since(connection, "lectures", since),
        }
    )


@bp.get("/api/state")
def state():
    if not authorized():
        return jsonify({"error": "Bad or missing token."}), 401
    connection = get_db()
    row = connection.execute(
        "SELECT COUNT(*) AS courses FROM courses WHERE deleted = 0"
    ).fetchone()
    lectures = connection.execute(
        "SELECT COUNT(*) AS lectures FROM lectures WHERE deleted = 0"
    ).fetchone()
    return jsonify(
        {
            "rev": current_rev(connection),
            "courses": row["courses"],
            "lectures": lectures["lectures"],
        }
    )


@bp.get("/health")
def health():
    connection = get_db()
    return jsonify({"status": "ok", "rev": current_rev(connection)})
