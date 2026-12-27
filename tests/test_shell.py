from pathlib import Path

STATIC = Path(__file__).resolve().parent.parent


def test_app_shell_files_exist():
    for name in ("app.js", "app.css", "db.js", "sync.js", "sw.js", "manifest.webmanifest"):
        assert (STATIC / name).exists(), f"{name} is missing from static"


def test_every_precached_file_exists():
    import re

    service_worker = (STATIC / "sw.js").read_text(encoding="utf-8")
    listed = re.findall(r'"\./([^"]+)"', service_worker)
    missing = [entry for entry in listed if entry != "" and not (STATIC / entry).exists()]
    assert listed, "the service worker precache list is empty"
    assert missing == [], f"precached files do not exist: {missing}"


def test_shell_covers_the_whole_app():
    import re

    service_worker = (STATIC / "sw.js").read_text(encoding="utf-8")
    listed = set(re.findall(r'"\./([^"]+)"', service_worker))
    assert {"app.js", "app.css", "db.js", "sync.js"} <= listed


def test_manifest_is_valid_json():
    import json

    manifest = json.loads((STATIC / "manifest.webmanifest").read_text(encoding="utf-8"))
    assert manifest["name"]
    assert manifest["start_url"]
    assert manifest["display"] == "standalone"


def test_index_serves_the_shell(client):
    response = client.get("/")
    assert response.status_code == 200
    body = response.get_data(as_text=True)
    assert 'dir="rtl"' in body
    assert "manifest.webmanifest" in body


def test_static_assets_are_served(client):
    for name in ("app.css", "app.js", "db.js", "sync.js", "sw.js", "manifest.webmanifest", "icon.svg"):
        assert client.get(f"/{name}").status_code == 200


def test_server_code_is_not_served(client):
    assert client.get("/server/sync.py").status_code == 404
    assert client.get("/run.py").status_code == 404
