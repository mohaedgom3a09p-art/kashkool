import assert from "node:assert/strict";
import { test } from "node:test";

import {
  isNewer,
  liveOnly,
  markDeleted,
  matchesQuery,
  mergeList,
  mergeRecord,
  pendingCount,
  settle,
  sortLectures,
  statusLabel,
  touch,
} from "../sync.js";

test("isNewer compares ISO stamps", () => {
  assert.equal(isNewer("2026-12-02T10:00:00+00:00", "2026-12-01T10:00:00+00:00"), true);
  assert.equal(isNewer("2026-11-01T10:00:00+00:00", "2026-12-01T10:00:00+00:00"), false);
  assert.equal(isNewer("2026-12-01T10:00:00+00:00", null), true);
});

test("mergeRecord keeps the newer remote copy", () => {
  const local = { id: "1", title: "قديم", updated_at: "2026-12-01T10:00:00+00:00", pending: true };
  const remote = { id: "1", title: "جديد", updated_at: "2026-12-02T10:00:00+00:00" };
  const merged = mergeRecord(local, remote);
  assert.equal(merged.title, "جديد");
  assert.equal(merged.pending, false);
});

test("mergeRecord keeps an unsent local edit", () => {
  const local = { id: "1", title: "تعديلي", updated_at: "2026-12-03T10:00:00+00:00", pending: true };
  const remote = { id: "1", title: "النسخة القديمة", updated_at: "2026-12-02T10:00:00+00:00" };
  const merged = mergeRecord(local, remote);
  assert.equal(merged.title, "تعديلي");
  assert.equal(merged.pending, true);
});

test("mergeRecord adopts a record the device has never seen", () => {
  const merged = mergeRecord(undefined, { id: "2", title: "محاضرة", updated_at: "2026-12-01T10:00:00+00:00" });
  assert.equal(merged.id, "2");
  assert.equal(merged.pending, false);
});

test("mergeList keeps local records the server does not know yet", () => {
  const local = [
    { id: "a", title: "محلية", updated_at: "2026-12-01T10:00:00+00:00", pending: true },
  ];
  const remote = [
    { id: "b", title: "بعيدة", updated_at: "2026-12-01T10:00:00+00:00" },
  ];
  const merged = mergeList(local, remote);
  assert.equal(merged.length, 2);
  assert.deepEqual(merged.map((item) => item.id).sort(), ["a", "b"]);
});

test("mergeList does not duplicate an id present on both sides", () => {
  const local = [{ id: "a", title: "محلية", updated_at: "2026-12-02T10:00:00+00:00", pending: true }];
  const remote = [{ id: "a", title: "بعيدة", updated_at: "2026-12-01T10:00:00+00:00" }];
  const merged = mergeList(local, remote);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].title, "محلية");
});

test("liveOnly hides tombstones", () => {
  const records = [
    { id: "a", deleted: false },
    { id: "b", deleted: true },
  ];
  assert.deepEqual(liveOnly(records).map((item) => item.id), ["a"]);
});

test("touch stamps the record and marks it pending", () => {
  const record = { id: "a", title: "محاضرة", updated_at: "2020-01-01T00:00:00+00:00" };
  const updated = touch(record);
  assert.equal(updated.pending, true);
  assert.notEqual(updated.updated_at, record.updated_at);
});

test("markDeleted leaves a tombstone that still syncs", () => {
  const updated = markDeleted({ id: "a", title: "محاضرة" });
  assert.equal(updated.deleted, true);
  assert.equal(updated.pending, true);
});

test("pendingCount adds both collections", () => {
  const courses = [{ id: "c", pending: true }];
  const lectures = [{ id: "l", pending: true }, { id: "m", pending: false }];
  assert.equal(pendingCount(courses, lectures), 2);
});

test("settle clears the pending flag from accepted records", () => {
  const records = [
    { id: "a", pending: true },
    { id: "b", pending: true },
  ];
  const accepted = [{ id: "a", rev: 7 }];
  const settled = settle(records, accepted);
  assert.equal(settled[0].pending, false);
  assert.equal(settled[0].rev, 7);
  assert.equal(settled[1].pending, true);
});

test("statusLabel speaks Arabic in every state", () => {
  assert.equal(statusLabel({ online: true, pending: 0, syncing: false }), "متزامن");
  assert.equal(statusLabel({ online: false, pending: 0, syncing: false }), "أوفلاين");
  assert.match(statusLabel({ online: false, pending: 3, syncing: false }), /3/);
  assert.equal(statusLabel({ online: true, pending: 0, syncing: true }), "بيزامن");
  assert.equal(statusLabel({ online: true, pending: 0, syncing: false, local: true }), "محفوظ على الجهاز");
});

test("sortLectures orders by week then title", () => {
  const lectures = [
    { id: "1", week: 3, title: "ب" },
    { id: "2", week: 1, title: "ب" },
    { id: "3", week: 1, title: "أ" },
  ];
  assert.deepEqual(sortLectures(lectures).map((item) => item.id), ["3", "2", "1"]);
});

test("matchesQuery searches titles and notes", () => {
  const lecture = { title: "شبكات", notes: "بروتوكول TCP" };
  assert.equal(matchesQuery(lecture, "tcp"), true);
  assert.equal(matchesQuery(lecture, "شبك"), true);
  assert.equal(matchesQuery(lecture, "قواعد"), false);
  assert.equal(matchesQuery(lecture, "   "), true);
});
