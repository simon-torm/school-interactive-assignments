#!/usr/bin/env python3
"""Standard-library contract tests for the V2 activity manifest."""

from __future__ import annotations

import copy
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SPEC = importlib.util.spec_from_file_location("validate_catalog", ROOT / "scripts" / "validate_catalog.py")
assert SPEC and SPEC.loader
module = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(module)


def valid_manifest() -> dict[str, object]:
    return {
        "schemaVersion": 2,
        "tags": [
            {"id": "review", "label": "Повторення", "group": "purpose"},
            {"id": "fractions", "label": "Звичайні дроби", "group": "topic"},
            {"id": "game", "label": "Гра", "group": "format"},
        ],
        "activities": [
            {
                "id": "fraction-kingdom",
                "title": "Королівство дробів",
                "subject": "math",
                "grades": [5, 6],
                "path": "activities/math/06-fraction-kingdom/",
                "summary": "Шість інтерактивних рівнів про дроби.",
                "tags": ["fractions", "game"],
            },
            {
                "id": "grade5-lighthouse",
                "title": "Маяк п’ятого класу",
                "subject": "math",
                "grades": [5],
                "path": "activities/math/06-grade5-lighthouse/",
                "summary": "Експедиція-повторення математики 5 класу.",
                "tags": ["review", "fractions", "game"],
            },
        ],
    }


def errors(data: object) -> list[str]:
    return module.validate_manifest_data(data, check_paths=False)


def expect_invalid(name: str, mutate) -> None:
    data = copy.deepcopy(valid_manifest())
    mutate(data)
    found = errors(data)
    assert found, f"{name}: expected invalid fixture"


def main() -> None:
    assert errors(valid_manifest()) == []
    assert module.is_allowed_public_file(Path("lighthouse-base.webp"))
    assert not module.is_allowed_public_file(Path("learner-data.bin"))
    expect_invalid("V1 envelope", lambda d: d.__setitem__("schemaVersion", 1))
    expect_invalid("extra envelope key", lambda d: d.__setitem__("extra", True))
    expect_invalid("missing tags registry", lambda d: d.pop("tags"))
    expect_invalid("wrong group", lambda d: d["tags"][0].__setitem__("group", "audience"))
    expect_invalid("untrimmed label", lambda d: d["tags"][0].__setitem__("label", " Повторення"))
    expect_invalid("duplicate id", lambda d: d["tags"][1].__setitem__("id", "review"))
    def duplicate_group_label(data: dict[str, object]) -> None:
        data["tags"][1]["group"] = "purpose"
        data["tags"][1]["label"] = "Повторення"
    expect_invalid("duplicate group label", duplicate_group_label)
    expect_invalid("registry order", lambda d: d["tags"].reverse())
    expect_invalid("unused registry tag", lambda d: d["tags"].insert(2, {"id": "geometry", "label": "Геометрія", "group": "topic"}))
    expect_invalid("missing record tags", lambda d: d["activities"][0].pop("tags"))
    expect_invalid("empty record tags", lambda d: d["activities"][0].__setitem__("tags", []))
    expect_invalid("unknown record tag", lambda d: d["activities"][0]["tags"].append("unknown"))
    expect_invalid("duplicate record tag", lambda d: d["activities"][0]["tags"].append("game"))
    expect_invalid("record tag order", lambda d: d["activities"][0]["tags"].reverse())
    expect_invalid("activity order", lambda d: d["activities"].reverse())
    expect_invalid("bad path subject", lambda d: d["activities"][0].__setitem__("path", "activities/computer-science/06-fraction-kingdom/"))
    expect_invalid("bad grade", lambda d: d["activities"][0].__setitem__("grades", [6, 5]))
    manifest = json.loads((ROOT / "activities-v2.json").read_text(encoding="utf-8"))
    lighthouse = next(record for record in manifest["activities"] if record["id"] == "grade5-lighthouse")
    assert lighthouse["grades"] == [5]
    assert lighthouse["summary"] == "Шість завдань з математики 5 класу, які крок за кроком засвічують маяк."
    grade4_review = next(record for record in manifest["activities"] if record["id"] == "grade4-lighthouse")
    assert grade4_review["grades"] == [5]
    assert grade4_review["path"] == "activities/math/07-grade4-lighthouse/"
    assert grade4_review["tags"] == ["review", "equations", "fractions", "geometry", "natural-numbers", "word-problems", "game"]
    inspector = next(record for record in manifest["activities"] if record["id"] == "percentage-inspector")
    assert inspector["title"] == "Інспектор відсотків"
    assert inspector["grades"] == [6]
    assert inspector["path"] == "activities/math/06-percentage-inspector/"
    assert inspector["tags"] == ["percentages", "game"]
    okruhlyandiya = next(record for record in manifest["activities"] if record["id"] == "okruhlyandiya")
    assert okruhlyandiya["title"] == "Округляндія"
    assert okruhlyandiya["grades"] == [5, 6]
    assert okruhlyandiya["path"] == "activities/math/05-okruhlyandiya/"
    assert okruhlyandiya["tags"] == ["decimals", "natural-numbers", "game"]
    json.dumps(valid_manifest(), ensure_ascii=False)
    print("PASS: V2 manifest positive and negative fixtures")


if __name__ == "__main__":
    main()
