import pytest

from server import create_app


@pytest.fixture
def app(tmp_path):
    return create_app(
        {
            "TESTING": True,
            "DATABASE": str(tmp_path / "kashkool-test.db"),
            "TOKEN": "",
        }
    )


@pytest.fixture
def client(app):
    return app.test_client()


def course(course_id="c1", name="شبكات", updated_at="2026-12-01T10:00:00+00:00", **extra):
    payload = {"id": course_id, "name": name, "updated_at": updated_at}
    payload.update(extra)
    return payload


def lecture(
    lecture_id="l1",
    course_id="c1",
    title="مقدمة في TCP/IP",
    updated_at="2026-12-01T10:05:00+00:00",
    **extra,
):
    payload = {
        "id": lecture_id,
        "course_id": course_id,
        "title": title,
        "updated_at": updated_at,
    }
    payload.update(extra)
    return payload
