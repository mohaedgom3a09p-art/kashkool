import pytest

from server import create_app


@pytest.fixture
def guarded(tmp_path):
    return create_app(
        {
            "TESTING": True,
            "DATABASE": str(tmp_path / "guarded.db"),
            "TOKEN": "s3cret",
        }
    )


def test_sync_needs_the_token_when_one_is_configured(guarded):
    client = guarded.test_client()
    assert client.post("/api/sync", json={"since": 0}).status_code == 401
    assert client.get("/api/state").status_code == 401


def test_correct_token_is_accepted(guarded):
    client = guarded.test_client()
    response = client.post(
        "/api/sync", json={"since": 0}, headers={"X-Kashkool-Token": "s3cret"}
    )
    assert response.status_code == 200


def test_wrong_token_is_rejected(guarded):
    client = guarded.test_client()
    response = client.post(
        "/api/sync", json={"since": 0}, headers={"X-Kashkool-Token": "nope"}
    )
    assert response.status_code == 401


def test_health_stays_open(guarded):
    assert guarded.test_client().get("/health").status_code == 200
