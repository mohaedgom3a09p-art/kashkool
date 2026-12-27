# kashkool

محاضراتك معاك، حتى من غير نت.

An offline-first lecture library for students. Every course, every lecture, your notes and what you have studied live in the browser and work with the network off. If you run the small sync server that ships with it, two devices stay in step.

![Lecture library](screenshots/app.png)

## The problem

Borg El Arab is not a place where you can count on mobile data. Lecture halls have no signal, and a PDF that lives in a WhatsApp group is gone the moment you clear storage. A student's notes should not depend on a connection.

So this is not a website that caches. It is a local database that happens to have a server.

## What it does

- Courses and lectures with week numbers, notes, and three states: not yet, studied, needs revision
- Everything is stored in IndexedDB, so the app opens and works with no network at all
- Installable as an app on the phone, launched from the home screen
- Search across titles and notes, offline, instantly
- Optional sync: point it at the server and edits move between devices
- No account, no tracking, no cloud you did not choose

![Lecture editor](screenshots/lecture.png)

## Two ways to run it

**Just the app.** Open `index.html` in a browser, or serve the folder with anything. There is no build step and no dependency. It runs entirely on the device and the sync pill reads "محفوظ على الجهاز".

**The app plus sync.** Start the server, then tap the sync pill in the app and give it the server address:

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

Open http://localhost:5000, tap the pill, enter `http://localhost:5000`. Two devices pointed at the same server now share the same library.

Want the demo data from the screenshots?

```bash
KASHKOOL_DATABASE=kashkool-demo.db python run.py
python scripts/seed_demo.py http://127.0.0.1:5000
```

## How the sync works

One request does both directions, which is what makes it usable on a bad connection:

```
POST /api/sync
{ "since": 17, "courses": [...pending...], "lectures": [...pending...] }
  -> { "rev": 23, "accepted": {...}, "courses": [...changed since 17...], "lectures": [...] }
```

- Every record carries an `updated_at` stamp and a server-assigned `rev`.
- The client keeps a `rev` cursor. The next sync asks for everything newer than it.
- A push is applied first, then the same response carries everything changed since the client's cursor, so a device that was offline for a week catches up in one round trip.
- Conflicts resolve last-write-wins on `updated_at`, and a tie keeps the server copy. The losing client is handed the winning record in `accepted`, so it never silently keeps a stale edit.
- Deletes are tombstones: `deleted: true` travels like any other change, so a deletion on one device does not get resurrected by another device that still has the row.
- Replaying a batch is idempotent. The same record pushed twice changes nothing the second time, because its stamp is not newer.

The merge rules live in `sync.js` as plain functions with no browser dependency, which is why they can be tested in Node without a DOM.

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `POST` | `/api/sync` | Push local changes and pull everything newer than `since` |
| `GET` | `/api/state` | Current revision and live counts |
| `GET` | `/health` | Liveness check |

If `KASHKOOL_TOKEN` is set, every API call needs an `X-Kashkool-Token` header. The app asks for it once and remembers it.

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `KASHKOOL_DATABASE` | `kashkool.db` | SQLite file |
| `KASHKOOL_TOKEN` | empty | Shared secret for the API, empty means open |
| `KASHKOOL_MAX_BATCH` | `500` | Records accepted in one sync |
| `PORT` | `5000` | Port for `run.py` |

## Tests

```bash
python -m pytest            # 30 tests, the sync API and the app shell
node --test client-tests/sync.test.mjs   # 14 tests, the merge rules
```

The Python suite covers push, pull, cursors, tombstones, conflict resolution both ways, idempotency, validation and the token guard. The Node suite covers the client merge rules: which copy wins, keeping an unsent edit, adopting an unknown record, settling accepted records, and the status labels. The shell test fails if `sw.js` lists a file that does not exist, which is the mistake that silently breaks offline mode.

## Deploying

The app is static, so GitHub Pages serves it with nothing else needed: the repository root is the site.

```bash
docker build -t kashkool .
docker run -p 8000:8000 -v "$PWD/data:/data" -e KASHKOOL_DATABASE=/data/kashkool.db kashkool
```

That is only for the sync server. The app itself needs no server at all.

## Known limits

- Last-write-wins is honest but blunt: two people editing the same lecture offline will lose one edit, and the loser is told by receiving the winner's copy rather than being warned first. A per-field merge is the next step.
- Clock skew matters. Stamps come from the device, so a phone with a wrong clock can win a conflict it should lose.
- The sync server is single-user by design. The token is one shared secret, not accounts.
- The Arabic webfont is progressive enhancement: with no network the app falls back to the system font and everything still works.

## License

MIT. See [LICENSE](LICENSE).
