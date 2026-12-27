import { putRecord, readAll, readMeta, writeAll, writeMeta } from "./db.js";
import {
  liveOnly,
  markDeleted,
  matchesQuery,
  mergeList,
  newId,
  pendingRecords,
  settle,
  sortLectures,
  statusLabel,
  touch,
} from "./sync.js";

const state = {
  courses: [],
  lectures: [],
  selected: null,
  query: "",
  rev: 0,
  online: navigator.onLine,
  syncing: false,
  token: localStorage.getItem("kashkool.token") || "",
  server: localStorage.getItem("kashkool.server") || "",
  editing: null,
  draftStatus: "new",
};

const byId = (id) => document.getElementById(id);
let toastTimer = null;
let syncTimer = null;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function toast(message) {
  const node = byId("toast");
  node.textContent = message;
  node.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => node.classList.remove("show"), 2400);
}

function replaceById(list, record) {
  const index = list.findIndex((item) => item.id === record.id);
  if (index === -1) return [...list, record];
  const copy = [...list];
  copy[index] = record;
  return copy;
}

function currentCourse() {
  return liveOnly(state.courses).find((course) => course.id === state.selected) || null;
}

function visibleLectures() {
  if (!state.selected) return [];
  return sortLectures(
    liveOnly(state.lectures)
      .filter((lecture) => lecture.course_id === state.selected)
      .filter((lecture) => matchesQuery(lecture, state.query))
  );
}

function renderStatus() {
  const node = byId("status");
  const pending = pendingRecords(state.courses).length + pendingRecords(state.lectures).length;
  node.textContent = statusLabel({
    online: state.online,
    pending,
    syncing: state.syncing,
    local: !state.server,
  });
  node.className = "status " + (state.server && state.online ? "online" : state.server ? "offline" : "");
}

function renderCourses() {
  const container = byId("courses");
  const courses = liveOnly(state.courses);
  container.innerHTML =
    `<button class="chip add" id="addCourse">+ مادة</button>` +
    courses
      .map(
        (course) =>
          `<button class="chip ${course.id === state.selected ? "active" : ""}" data-course="${escapeHtml(course.id)}">${escapeHtml(course.name)}</button>`
      )
      .join("");
  byId("addCourse").addEventListener("click", openCourseDialog);
}

function renderLectures() {
  const container = byId("lectures");
  const course = currentCourse();
  byId("courseTitle").textContent = course ? course.name : "مفيش مواد لسه";
  const lectures = visibleLectures();
  byId("courseCount").textContent = course
    ? `${lectures.length} محاضرة`
    : "ابدأ بإضافة مادة";

  if (!course) {
    container.innerHTML = `<div class="empty">ضيف مادة الأول، وبعدها ابدأ تسجل محاضراتها.</div>`;
    return;
  }
  if (lectures.length === 0) {
    container.innerHTML = `<div class="empty">مفيش محاضرات هنا. دوس + وسجل أول واحدة.</div>`;
    return;
  }

  const labels = { new: "لسه", studied: "خلصتها", revise: "مراجعة" };
  container.innerHTML = lectures
    .map(
      (lecture) => `
      <button class="lecture" data-lecture="${escapeHtml(lecture.id)}">
        <div class="row">
          <h3>${escapeHtml(lecture.title)}</h3>
          ${lecture.pending ? '<span class="pending-dot" title="مستنية تتزامن"></span>' : ""}
        </div>
        <div class="meta">
          <span class="badge ${escapeHtml(lecture.status)}">${labels[lecture.status] || "لسه"}</span>
          <span class="week">أسبوع ${escapeHtml(lecture.week)}</span>
        </div>
        ${lecture.notes ? `<p class="snippet">${escapeHtml(lecture.notes)}</p>` : ""}
      </button>`
    )
    .join("");

  for (const button of container.querySelectorAll("[data-lecture]")) {
    button.addEventListener("click", () => openLectureDialog(button.dataset.lecture));
  }
}

function ensureSelection() {
  const courses = liveOnly(state.courses);
  if (!courses.some((course) => course.id === state.selected)) {
    state.selected = courses.length ? courses[0].id : null;
  }
}

function render() {
  ensureSelection();
  renderStatus();
  renderCourses();
  renderLectures();
}

async function persist() {
  await writeAll("courses", state.courses);
  await writeAll("lectures", state.lectures);
  await writeMeta("rev", state.rev);
}

function scheduleSync() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(syncNow, 500);
}

async function syncNow() {
  if (!state.server || state.syncing) return;
  state.syncing = true;
  renderStatus();
  try {
    const response = await fetch(`${state.server.replace(/\/$/, "")}/api/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(state.token ? { "X-Kashkool-Token": state.token } : {}),
      },
      body: JSON.stringify({
        since: state.rev,
        courses: pendingRecords(state.courses),
        lectures: pendingRecords(state.lectures),
      }),
    });
    if (response.status === 401) {
      const supplied = window.prompt("الخادم محتاج رمز. اكتبه هنا:");
      if (supplied) {
        state.token = supplied.trim();
        localStorage.setItem("kashkool.token", state.token);
        scheduleSync();
      }
      return;
    }
    if (!response.ok) throw new Error(`sync ${response.status}`);
    const payload = await response.json();
    state.courses = settle(mergeList(state.courses, payload.courses), payload.accepted.courses);
    state.lectures = settle(mergeList(state.lectures, payload.lectures), payload.accepted.lectures);
    state.rev = payload.rev;
    state.online = true;
    await persist();
  } catch (error) {
    state.online = navigator.onLine && state.online;
    if (navigator.onLine) {
      toast("الخادم مش راد، شغلك محفوظ وهيتزامن بعدين");
    }
  } finally {
    state.syncing = false;
    render();
  }
}

function openCourseDialog() {
  byId("courseName").value = "";
  byId("courseCode").value = "";
  byId("courseDialog").showModal();
  byId("courseName").focus();
}

function openLectureDialog(lectureId) {
  if (!currentCourse()) {
    toast("ضيف مادة الأول");
    return;
  }
  const existing = lectureId
    ? state.lectures.find((lecture) => lecture.id === lectureId)
    : null;
  state.editing = existing || null;
  state.draftStatus = existing ? existing.status : "new";
  byId("lectureHeading").textContent = existing ? "تعديل المحاضرة" : "محاضرة جديدة";
  byId("lectureTitle").value = existing ? existing.title : "";
  byId("lectureWeek").value = existing ? existing.week : 1;
  byId("lectureNotes").value = existing ? existing.notes : "";
  byId("deleteLecture").style.display = existing ? "inline-block" : "none";
  paintStatusChoices();
  byId("lectureDialog").showModal();
  byId("lectureTitle").focus();
}

function paintStatusChoices() {
  for (const button of byId("statusChoices").querySelectorAll("[data-status]")) {
    button.classList.toggle("active", button.dataset.status === state.draftStatus);
  }
}

async function saveCourse(name, code) {
  const record = touch({
    id: newId(),
    name: name.trim(),
    code: code.trim(),
    color: "mint",
    updated_at: null,
    deleted: false,
    pending: true,
  });
  state.courses = replaceById(state.courses, record);
  state.selected = record.id;
  await putRecord("courses", record);
  render();
  scheduleSync();
}

async function saveLecture(values) {
  const base = state.editing || {
    id: newId(),
    course_id: state.selected,
    updated_at: null,
    deleted: false,
    pending: true,
  };
  const record = touch({ ...base, ...values });
  state.lectures = replaceById(state.lectures, record);
  await putRecord("lectures", record);
  render();
  scheduleSync();
}

async function deleteLecture() {
  if (!state.editing) return;
  const record = markDeleted(state.editing);
  state.lectures = replaceById(state.lectures, record);
  await putRecord("lectures", record);
  byId("lectureDialog").close();
  render();
  scheduleSync();
}

function wire() {
  byId("search").addEventListener("input", (event) => {
    state.query = event.target.value;
    renderLectures();
  });

  byId("addLecture").addEventListener("click", () => openLectureDialog(null));

  for (const button of document.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => byId(button.dataset.close).close());
  }

  byId("courseForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = byId("courseName").value.trim();
    if (!name) return;
    await saveCourse(name, byId("courseCode").value);
    byId("courseDialog").close();
  });

  byId("statusChoices").addEventListener("click", (event) => {
    const button = event.target.closest("[data-status]");
    if (!button) return;
    state.draftStatus = button.dataset.status;
    paintStatusChoices();
  });

  byId("lectureForm").addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = byId("lectureTitle").value.trim();
    if (!title) return;
    await saveLecture({
      title,
      week: Number(byId("lectureWeek").value) || 1,
      notes: byId("lectureNotes").value,
      status: state.draftStatus,
    });
    byId("lectureDialog").close();
  });

  byId("deleteLecture").addEventListener("click", deleteLecture);

  byId("status").addEventListener("click", () => {
    const supplied = window.prompt(
      "عنوان خادم المزامنة (اتركه فاضي عشان يشتغل على الجهاز بس):",
      state.server
    );
    if (supplied === null) return;
    state.server = supplied.trim();
    localStorage.setItem("kashkool.server", state.server);
    if (state.server) {
      const token = window.prompt("رمز الخادم لو فيه (اختياري):", state.token);
      if (token !== null) {
        state.token = token.trim();
        localStorage.setItem("kashkool.token", state.token);
      }
    }
    renderStatus();
    syncNow();
  });

  window.addEventListener("online", () => {
    state.online = true;
    renderStatus();
    syncNow();
  });

  window.addEventListener("offline", () => {
    state.online = false;
    renderStatus();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncNow();
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  try {
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
  } catch (error) {
    toast("التطبيق شغال، بس مش هيتحفظ للاستخدام أوفلاين");
  }
}

async function boot() {
  state.courses = await readAll("courses");
  state.lectures = await readAll("lectures");
  state.rev = await readMeta("rev", 0);
  const courses = liveOnly(state.courses);
  state.selected = courses.length ? courses[0].id : null;
  wire();
  render();
  if (state.server) {
    await syncNow();
  }
  registerServiceWorker();
}

boot();
