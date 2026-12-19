from __future__ import annotations

import json
import sqlite3
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .schemas import (
    Detection,
    ObservationContext,
    Recommendation,
    SeverityAssessment,
)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _json(value: Any) -> str:
    return json.dumps(value, ensure_ascii=False)


class Storage:
    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init()

    def _connect(self) -> sqlite3.Connection:
        connection = sqlite3.connect(self.db_path, timeout=30)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute("PRAGMA foreign_keys=ON")
        return connection

    def _init(self) -> None:
        with self._connect() as connection:
            connection.executescript(
                """
                CREATE TABLE IF NOT EXISTS observations (
                    id TEXT PRIMARY KEY,
                    segment_id TEXT NOT NULL,
                    surface_type TEXT NOT NULL,
                    image_path TEXT NOT NULL,
                    annotated_path TEXT,
                    mask_path TEXT,
                    context_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS detections (
                    detection_id TEXT NOT NULL,
                    observation_id TEXT NOT NULL,
                    class_name TEXT NOT NULL,
                    confidence REAL NOT NULL,
                    x1 REAL NOT NULL, y1 REAL NOT NULL,
                    x2 REAL NOT NULL, y2 REAL NOT NULL,
                    area_ratio REAL NOT NULL,
                    model_version TEXT NOT NULL,
                    PRIMARY KEY (observation_id, detection_id),
                    FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS severity (
                    observation_id TEXT PRIMARY KEY,
                    score REAL NOT NULL,
                    level TEXT NOT NULL,
                    factors_json TEXT NOT NULL,
                    engine_version TEXT NOT NULL,
                    FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS recommendations (
                    id TEXT PRIMARY KEY,
                    observation_id TEXT NOT NULL,
                    engine TEXT NOT NULL,
                    model TEXT NOT NULL,
                    priority TEXT NOT NULL,
                    severity_level TEXT NOT NULL,
                    spatial_summary TEXT NOT NULL,
                    hotspots_json TEXT NOT NULL,
                    actions_json TEXT NOT NULL,
                    equipment_json TEXT NOT NULL,
                    access_notes TEXT NOT NULL,
                    recycling_notes TEXT NOT NULL,
                    safety_json TEXT NOT NULL,
                    data_quality_json TEXT NOT NULL,
                    uncertainties_json TEXT NOT NULL,
                    evidence_json TEXT NOT NULL,
                    raw_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS feedback (
                    id TEXT PRIMARY KEY,
                    observation_id TEXT NOT NULL,
                    detection_id TEXT,
                    corrected_class TEXT,
                    reason TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
                );
        """
            )
            self._migrate_detections(connection)
            connection.executescript(
                """
                CREATE INDEX IF NOT EXISTS idx_detections_observation
                ON detections(observation_id);
                CREATE INDEX IF NOT EXISTS idx_recommendations_observation
                ON recommendations(observation_id);
                """
            )

    @staticmethod
    def _migrate_detections(connection: sqlite3.Connection) -> None:
        """Allow det_001 to exist once per observation instead of globally.

        The first prototype used detection_id as a global primary key. Re-running
        detection on a new image then failed with UNIQUE constraint. The composite
        key keeps readable per-observation IDs and preserves existing history.
        """
        row = connection.execute(
            "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'detections'"
        ).fetchone()
        if row is None or "PRIMARY KEY (observation_id, detection_id)" in (row["sql"] or ""):
            return
        connection.executescript(
            """
            ALTER TABLE detections RENAME TO detections_old;
            CREATE TABLE detections (
                detection_id TEXT NOT NULL,
                observation_id TEXT NOT NULL,
                class_name TEXT NOT NULL,
                confidence REAL NOT NULL,
                x1 REAL NOT NULL, y1 REAL NOT NULL,
                x2 REAL NOT NULL, y2 REAL NOT NULL,
                area_ratio REAL NOT NULL,
                model_version TEXT NOT NULL,
                PRIMARY KEY (observation_id, detection_id),
                FOREIGN KEY (observation_id) REFERENCES observations(id) ON DELETE CASCADE
            );
            INSERT OR IGNORE INTO detections
                (detection_id, observation_id, class_name, confidence,
                 x1, y1, x2, y2, area_ratio, model_version)
            SELECT detection_id, observation_id, class_name, confidence,
                   x1, y1, x2, y2, area_ratio, model_version
            FROM detections_old;
            DROP TABLE detections_old;
            """
        )

    # ---------------------------------------------------------------- observations
    def create_observation(
        self,
        observation_id: str,
        segment_id: str,
        surface_type: str,
        image_path: str,
        context: ObservationContext,
    ) -> dict[str, Any]:
        created_at = _now()
        with self._connect() as connection:
            connection.execute(
                """
                INSERT INTO observations
                (id, segment_id, surface_type, image_path, context_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (
                    observation_id,
                    segment_id,
                    surface_type,
                    image_path,
                    context.model_dump_json(),
                    created_at,
                ),
            )
        return {
            "observation_id": observation_id,
            "segment_id": segment_id,
            "surface_type": surface_type,
            "image_path": image_path,
            "context": context.model_dump(mode="json"),
            "created_at": created_at,
        }

    def get_observation(self, observation_id: str) -> dict[str, Any] | None:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT * FROM observations WHERE id = ?", (observation_id,)
            ).fetchone()
        if row is None:
            return None
        return self._observation_row(row)

    def list_observations(self, limit: int = 50) -> list[dict[str, Any]]:
        with self._connect() as connection:
            rows = connection.execute(
                """
                SELECT o.*,
                       (SELECT COUNT(*) FROM detections d WHERE d.observation_id = o.id) AS detection_count,
                       (SELECT COUNT(*) FROM recommendations r WHERE r.observation_id = o.id) AS recommendation_count
                FROM observations o
                ORDER BY o.created_at DESC
                LIMIT ?
                """,
                (max(1, min(limit, 200)),),
            ).fetchall()
        result = []
        for row in rows:
            item = self._observation_row(row)
            item["has_detection"] = int(row["detection_count"]) > 0
            item["has_recommendation"] = int(row["recommendation_count"]) > 0
            result.append(item)
        return result

    def update_observation_paths(
        self,
        observation_id: str,
        annotated_path: str | None,
        mask_path: str | None,
    ) -> None:
        with self._connect() as connection:
            connection.execute(
                "UPDATE observations SET annotated_path = ?, mask_path = ? WHERE id = ?",
                (annotated_path, mask_path, observation_id),
            )

    @staticmethod
    def _observation_row(row: sqlite3.Row) -> dict[str, Any]:
        data = dict(row)
        context = json.loads(data.pop("context_json"))
        return {
            "observation_id": data["id"],
            "segment_id": data["segment_id"],
            "surface_type": data["surface_type"],
            "image_path": data["image_path"],
            "annotated_path": data["annotated_path"],
            "mask_path": data["mask_path"],
            "context": context,
            "created_at": data["created_at"],
        }

    # ---------------------------------------------------------------- detections
    def save_detections(self, observation_id: str, detections: list[Detection]) -> None:
        with self._connect() as connection:
            connection.execute("DELETE FROM detections WHERE observation_id = ?", (observation_id,))
            for detection in detections:
                x1, y1, x2, y2 = detection.box
                connection.execute(
                    """
                    INSERT INTO detections
                    (detection_id, observation_id, class_name, confidence,
                     x1, y1, x2, y2, area_ratio, model_version)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        detection.detection_id,
                        observation_id,
                        detection.class_name,
                        detection.confidence,
                        x1,
                        y1,
                        x2,
                        y2,
                        detection.area_ratio,
                        detection.model_version,
                    ),
                )

    def get_detections(self, observation_id: str) -> list[Detection]:
        with self._connect() as connection:
            rows = connection.execute(
                "SELECT * FROM detections WHERE observation_id = ? ORDER BY confidence DESC",
                (observation_id,),
            ).fetchall()
        return [
            Detection(
                detection_id=row["detection_id"],
                class_name=row["class_name"],
                confidence=row["confidence"],
                box=[row["x1"], row["y1"], row["x2"], row["y2"]],
                area_ratio=row["area_ratio"],
                model_version=row["model_version"],
            )
            for row in rows
        ]

    # ---------------------------------------------------------------- severity
    def save_severity(self, observation_id: str, severity: SeverityAssessment) -> None:
        with self._connect() as connection:
            connection.execute(
                """
                INSERT INTO severity
                (observation_id, score, level, factors_json, engine_version)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(observation_id) DO UPDATE SET
                    score = excluded.score,
                    level = excluded.level,
                    factors_json = excluded.factors_json,
                    engine_version = excluded.engine_version
                """,
                (
                    observation_id,
                    severity.score,
                    severity.level.value,
                    _json(severity.factors),
                    severity.engine_version,
                ),
            )

    def get_severity(self, observation_id: str) -> SeverityAssessment | None:
        with self._connect() as connection:
            row = connection.execute(
                "SELECT * FROM severity WHERE observation_id = ?", (observation_id,)
            ).fetchone()
        if row is None:
            return None
        return SeverityAssessment(
            score=row["score"],
            level=row["level"],
            factors=json.loads(row["factors_json"]),
            engine_version=row["engine_version"],
        )

    # ---------------------------------------------------------------- recommendations
    def save_recommendation(
        self,
        observation_id: str,
        recommendation: Recommendation,
        engine: str,
        model: str,
    ) -> str:
        recommendation_id = "rec_" + uuid.uuid4().hex[:12]
        with self._connect() as connection:
            connection.execute(
                """
                INSERT INTO recommendations
                (id, observation_id, engine, model, priority, severity_level,
                 spatial_summary, hotspots_json, actions_json, equipment_json,
                 access_notes, recycling_notes, safety_json, data_quality_json,
                 uncertainties_json, evidence_json, raw_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    recommendation_id,
                    observation_id,
                    engine,
                    model,
                    recommendation.priority.value,
                    recommendation.severity.level.value,
                    recommendation.spatial_summary,
                    _json([h.model_dump(mode="json") for h in recommendation.hotspots]),
                    _json([a.model_dump(mode="json") for a in recommendation.recommended_actions]),
                    _json(recommendation.equipment),
                    recommendation.access_notes,
                    recommendation.recycling_notes,
                    _json(recommendation.safety_notes),
                    _json(recommendation.data_quality.model_dump(mode="json")),
                    _json(recommendation.uncertainties),
                    _json(recommendation.evidence_detection_ids),
                    recommendation.model_dump_json(),
                    _now(),
                ),
            )
        return recommendation_id

    def get_recommendation(self, observation_id: str) -> dict[str, Any] | None:
        with self._connect() as connection:
            row = connection.execute(
                """
                SELECT * FROM recommendations
                WHERE observation_id = ?
                ORDER BY created_at DESC
                LIMIT 1
                """,
                (observation_id,),
            ).fetchone()
        if row is None:
            return None
        return {
            "recommendation_id": row["id"],
            "observation_id": row["observation_id"],
            "engine": row["engine"],
            "model": row["model"],
            "priority": row["priority"],
            "severity_level": row["severity_level"],
            "spatial_summary": row["spatial_summary"],
            "hotspots": json.loads(row["hotspots_json"]),
            "actions": json.loads(row["actions_json"]),
            "equipment": json.loads(row["equipment_json"]),
            "access_notes": row["access_notes"],
            "recycling_notes": row["recycling_notes"],
            "safety_notes": json.loads(row["safety_json"]),
            "data_quality": json.loads(row["data_quality_json"]),
            "uncertainties": json.loads(row["uncertainties_json"]),
            "evidence_detection_ids": json.loads(row["evidence_json"]),
            "raw": json.loads(row["raw_json"]),
            "created_at": row["created_at"],
        }

    # ---------------------------------------------------------------- feedback
    def add_feedback(
        self,
        observation_id: str,
        detection_id: str | None,
        corrected_class: str | None,
        reason: str,
    ) -> str:
        feedback_id = "fb_" + uuid.uuid4().hex[:12]
        with self._connect() as connection:
            connection.execute(
                """
                INSERT INTO feedback
                (id, observation_id, detection_id, corrected_class, reason, created_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (feedback_id, observation_id, detection_id, corrected_class, reason, _now()),
            )
        return feedback_id

    def get_full(self, observation_id: str) -> dict[str, Any] | None:
        observation = self.get_observation(observation_id)
        if observation is None:
            return None
        severity = self.get_severity(observation_id)
        return {
            "observation": observation,
            "detections": [d.model_dump(mode="json") for d in self.get_detections(observation_id)],
            "severity": severity.model_dump(mode="json") if severity else None,
            "recommendation": self.get_recommendation(observation_id),
        }
