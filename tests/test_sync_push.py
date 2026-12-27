from conftest import course, lecture


def test_empty_sync_reports_revision_zero(client):
    payload = client.post("/api/sync", json={"since": 0}).get_json()
    assert payload["rev"] == 0
    assert payload["courses"] == []
    assert payload["lectures"] == []


def test_pushing_a_course_assigns_a_revision(client):
    payload = client.post("/api/sync", json={"since": 0, "courses": [course()]}).get_json()
    assert payload["rev"] == 1
    assert payload["accepted"]["courses"][0]["rev"] == 1
    assert payload["accepted"]["courses"][0]["name"] == "شبكات"


def test_pulled_course_comes_back_with_the_payload(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post("/api/sync", json={"since": 0}).get_json()
    assert len(payload["courses"]) == 1
    assert payload["courses"][0]["id"] == "c1"
    assert payload["courses"][0]["deleted"] is False


def test_pull_since_current_revision_is_empty(client):
    first = client.post("/api/sync", json={"since": 0, "courses": [course()]}).get_json()
    payload = client.post("/api/sync", json={"since": first["rev"]}).get_json()
    assert payload["courses"] == []
    assert payload["lectures"] == []


def test_pushing_a_lecture_links_to_its_course(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync", json={"since": 0, "lectures": [lecture()]}
    ).get_json()
    saved = payload["accepted"]["lectures"][0]
    assert saved["course_id"] == "c1"
    assert saved["status"] == "new"
    assert saved["week"] == 1


def test_two_pushes_advance_the_revision_each_time(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    second = client.post(
        "/api/sync", json={"since": 0, "lectures": [lecture()]}
    ).get_json()
    assert second["rev"] == 2


def test_records_without_an_id_are_skipped(client):
    payload = client.post(
        "/api/sync", json={"since": 0, "courses": [{"name": "بلا معرف"}]}
    ).get_json()
    assert payload["accepted"]["courses"] == []
    assert payload["rev"] == 0


def test_lectures_without_a_course_are_skipped(client):
    payload = client.post(
        "/api/sync", json={"since": 0, "lectures": [lecture(course_id="")]}
    ).get_json()
    assert payload["accepted"]["lectures"] == []


def test_unknown_status_falls_back_to_new(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync", json={"since": 0, "lectures": [lecture(status="finished")]}
    ).get_json()
    assert payload["accepted"]["lectures"][0]["status"] == "new"


def test_week_is_clamped(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync", json={"since": 0, "lectures": [lecture(week=999)]}
    ).get_json()
    assert payload["accepted"]["lectures"][0]["week"] == 60


def test_long_titles_are_cut(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync", json={"since": 0, "lectures": [lecture(title="ا" * 400)]}
    ).get_json()
    assert len(payload["accepted"]["lectures"][0]["title"]) == 200


def test_oversized_batches_are_rejected(client):
    courses = [course(course_id=f"c{index}") for index in range(501)]
    response = client.post("/api/sync", json={"since": 0, "courses": courses})
    assert response.status_code == 413
