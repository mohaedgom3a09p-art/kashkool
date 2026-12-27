export function nowStamp() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "+00:00");
}

export function newId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2, 10);
  return `local-${Date.now().toString(36)}-${random}`;
}

export function isNewer(candidate, reference) {
  if (!reference) return true;
  if (!candidate) return false;
  return String(candidate) > String(reference);
}

export function mergeRecord(local, remote) {
  if (!remote) return local;
  if (!local) return { ...remote, pending: false };
  const winner = isNewer(remote.updated_at, local.updated_at) ? remote : local;
  const pending = winner === local ? Boolean(local.pending) : false;
  return { ...winner, pending };
}

export function mergeList(localRecords, remoteRecords) {
  const byId = new Map();
  for (const record of localRecords) {
    byId.set(record.id, record);
  }
  for (const record of remoteRecords) {
    byId.set(record.id, mergeRecord(byId.get(record.id), record));
  }
  return [...byId.values()];
}

export function liveOnly(records) {
  return records.filter((record) => !record.deleted);
}

export function pendingRecords(records) {
  return records.filter((record) => record.pending);
}

export function pendingCount(courses, lectures) {
  return pendingRecords(courses).length + pendingRecords(lectures).length;
}

export function touch(record) {
  return { ...record, updated_at: nowStamp(), pending: true };
}

export function markDeleted(record) {
  return { ...record, deleted: true, updated_at: nowStamp(), pending: true };
}

export function settle(records, accepted) {
  const byId = new Map(accepted.map((record) => [record.id, record]));
  return records.map((record) => {
    const saved = byId.get(record.id);
    if (!saved) return record;
    return { ...saved, pending: false };
  });
}

export function statusLabel({ online, pending, syncing, local }) {
  if (local) return "محفوظ على الجهاز";
  if (syncing) return "بيزامن";
  if (!online) return pending > 0 ? `أوفلاين · ${pending} في الانتظار` : "أوفلاين";
  if (pending > 0) return `${pending} في الانتظار`;
  return "متزامن";
}

export function sortLectures(lectures) {
  return [...lectures].sort((left, right) => {
    if (left.week !== right.week) return left.week - right.week;
    return String(left.title).localeCompare(String(right.title), "ar");
  });
}

export function matchesQuery(lecture, query) {
  const needle = String(query || "").trim().toLowerCase();
  if (!needle) return true;
  const haystack = `${lecture.title} ${lecture.notes}`.toLowerCase();
  return haystack.includes(needle);
}
