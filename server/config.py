import os


class Config:
    DATABASE = os.environ.get("KASHKOOL_DATABASE", "kashkool.db")
    TOKEN = os.environ.get("KASHKOOL_TOKEN", "")
    MAX_BATCH = int(os.environ.get("KASHKOOL_MAX_BATCH", "500"))
    TITLE_LIMIT = 200
    NOTES_LIMIT = 20000
    NAME_LIMIT = 120
    LECTURE_STATUSES = ("new", "studied", "revise")
