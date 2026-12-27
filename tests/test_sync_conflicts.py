from conftest import course, lecture


def test_newer_client_update_wins(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync",
        json={"since": 0, "courses": [course(name="شبكات متقدمة", updated_at="2026-12-02T10:00:00+00:00")]},
    ).get_json()
    assert payload["accepted"]["courses"][0]["name"] == "شبكات متقدمة"


def test_older_client_update_loses_to_the_server(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync",
        json={"since": 0, "courses": [course(name="اسم قديم", updated_at="2026-11-01T10:00:00+00:00")]},
    ).get_json()
    accepted = payload["accepted"]["courses"][0]
    assert accepted["name"] == "شبكات"
    assert accepted["rev"] == 1


def test_a_tie_keeps_the_server_copy(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync",
        json={"since": 0, "courses": [course(name="تعديل بنفس الوقت")]},
    ).get_json()
    assert payload["accepted"]["courses"][0]["name"] == "شبكات"


def test_replaying_a_batch_is_idempotent(client):
    batch = {"since": 0, "courses": [course()], "lectures": [lecture()]}
    first = client.post("/api/sync", json=batch).get_json()
    second = client.post("/api/sync", json=batch).get_json()
    assert first["rev"] == second["rev"]
    assert second["accepted"]["courses"][0]["rev"] == first["accepted"]["courses"][0]["rev"]


def test_deleting_a_record_travels_as_a_tombstone(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    payload = client.post(
        "/api/sync",
        json={"since": 0, "courses": [course(deleted=True, updated_at="2026-12-05T10:00:00+00:00")]},
    ).get_json()
    assert payload["accepted"]["courses"][0]["deleted"] is True
    pulled = client.post("/api/sync", json={"since": 0}).get_json()
    assert pulled["courses"][0]["deleted"] is True


def test_deleted_records_stay_out_of_the_state_counts(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    client.post(
        "/api/sync",
        json={"since": 0, "courses": [course(deleted=True, updated_at="2026-12-05T10:00:00+00:00")]},
    )
    payload = client.get("/api/state").get_json()
    assert payload["courses"] == 0


def test_second_device_sees_only_what_changed(client):
    client.post("/api/sync", json={"since": 0, "courses": [course()]})
    first_pull = client.post("/api/sync", json={"since": 0}).get_json()
    client.post("/api/sync", json={"since": 0, "lectures": [lecture()]})
    second_pull = client.post("/api/sync", json={"since": first_pull["rev"]}).get_json()
    assert second_pull["courses"] == []
    assert len(second_pull["lectures"]) == 1
