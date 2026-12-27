from pathlib import Path

from flask import Flask, jsonify, send_from_directory

from .config import Config
from .db import init_app as register_db
from .db import init_db
from .sync import bp as sync_blueprint

ROOT = Path(__file__).resolve().parent.parent

ASSETS = frozenset(
    {
        "app.css",
        "app.js",
        "db.js",
        "sync.js",
        "sw.js",
        "manifest.webmanifest",
        "icon.svg",
    }
)


def create_app(test_config=None):
    app = Flask(__name__)
    app.config.from_object(Config)
    if test_config:
        app.config.update(test_config)
    register_db(app)
    app.register_blueprint(sync_blueprint)

    @app.get("/")
    def index():
        return send_from_directory(ROOT, "index.html")

    @app.get("/<path:filename>")
    def asset(filename):
        if filename not in ASSETS:
            return jsonify({"error": "Not found."}), 404
        return send_from_directory(ROOT, filename)

    with app.app_context():
        init_db()

    return app
