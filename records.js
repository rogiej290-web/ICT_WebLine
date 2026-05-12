import { db } from "./firebase.js";
import {
  collection,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

// ── State ──────────────────────────────────────────────
let allRecords = [];

// ── Real-time listener (no deleted filter) ─────────────
onSnapshot(collection(db, "tasks"), (snapshot) => {
  allRecords = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
  updateRecordStats();
  renderRecords();
  updateRecordsBadge();
});

// ── Sidebar badge ──────────────────────────────────────
function updateRecordsBadge() {
  const badge = document.getElementById("recordsBadge");
  if (badge) badge.textContent = allRecords.length;
}

// ── Stat cards ─────────────────────────────────────────
function updateRecordStats() {
  const totalEl   = document.getElementById("recStatTotal");
  const doneEl    = document.getElementById("recStatDone");
  const deletedEl = document.getElementById("recStatDeleted");
  if (!totalEl || !doneEl || !deletedEl) return;

  totalEl.textContent   = allRecords.length;
  doneEl.textContent    = allRecords.filter(t => t.done && !t.deleted).length;
  deletedEl.textContent = allRecords.filter(t => t.deleted).length;
}

// ── Render records table ───────────────────────────────
window.renderRecords = function () {
  const filter      = document.getElementById("recordsFilter")?.value || "all";
  const recordsList = document.getElementById("recordsList");
  if (!recordsList) return;

  let filtered = allRecords;
  if (filter === "active")  filtered = allRecords.filter(t => !t.done && !t.deleted);
  if (filter === "done")    filtered = allRecords.filter(t => t.done && !t.deleted);
  if (filter === "deleted") filtered = allRecords.filter(t => t.deleted);

  // Sort: deleted last, then by due date
  filtered = [...filtered].sort((a, b) => {
    if (!!a.deleted !== !!b.deleted) return a.deleted ? 1 : -1;
    return (a.dueDate || "9999") < (b.dueDate || "9999") ? -1 : 1;
  });

  if (filtered.length === 0) {
    recordsList.innerHTML = `<div class="list-empty">No records found.</div>`;
    return;
  }

  recordsList.innerHTML = `
    <table class="records-table">
      <thead>
        <tr>
          <th>Title</th>
          <th>Assigned</th>
          <th>Due date</th>
          <th>Priority</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.map(task => {
          const dueFmt = task.dueDate
            ? new Date(task.dueDate + "T00:00:00").toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" })
            : "—";

          const statusLabel = task.deleted ? "deleted" : task.done ? "done" : "active";

          return `
            <tr class="${task.deleted ? 'rec-deleted' : ''}">
              <td>${task.title}</td>
              <td style="color: var(--text-secondary);">${Array.isArray(task.staff) ? task.staff.join(', ') : (task.staff || '—')}</td>
              <td style="font-family: var(--font-mono); font-size: 12px; color: var(--text-secondary);">${dueFmt}</td>
              <td>
                <span class="priority-badge ${task.priority || 'medium'}">${task.priority || 'medium'}</span>
              </td>
              <td>
                <span class="rec-status-badge ${statusLabel}">${statusLabel}</span>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
};