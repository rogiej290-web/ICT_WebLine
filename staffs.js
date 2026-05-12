import { db } from "./firebase.js";
import {
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

// ── State ──────────────────────────────────────────────
let allStaffs = [];
let allTasksForStaff = [];

// ── Real-time listener: staffs ─────────────────────────
onSnapshot(collection(db, "staffs"), (snapshot) => {
  allStaffs = snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(s => !s.deleted);

  updateStaffStats();
  renderStaffs();
});

// ── Real-time listener: tasks (for assigned tasks view) ─
onSnapshot(collection(db, "tasks"), (snapshot) => {
  allTasksForStaff = snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(t => !t.deleted);
});

// ── Stat cards ─────────────────────────────────────────
function updateStaffStats() {
  const totalEl    = document.getElementById("staffStatTotal");
  const activeEl   = document.getElementById("staffStatActive");
  const inactiveEl = document.getElementById("staffStatInactive");
  if (!totalEl || !activeEl || !inactiveEl) return;

  totalEl.textContent    = allStaffs.length;
  activeEl.textContent   = allStaffs.filter(s => s.status === "active").length;
  inactiveEl.textContent = allStaffs.filter(s => s.status === "inactive").length;
}

// ── Render staff list ──────────────────────────────────
window.renderStaffs = function () {
  const filter    = document.getElementById("staffFilter")?.value || "all";
  const staffList = document.getElementById("staffList");
  if (!staffList) return;

  let filtered = allStaffs;
  if (filter === "active")   filtered = allStaffs.filter(s => s.status === "active");
  if (filter === "inactive") filtered = allStaffs.filter(s => s.status === "inactive");

  if (filtered.length === 0) {
    staffList.innerHTML = '<div class="list-empty">No staff found.</div>';
    return;
  }

  // Sort alphabetically by name
  filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));

  staffList.innerHTML = filtered.map(staff => {
    const initials = staff.name
      .split(" ")
      .map(w => w[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();

    const assignedCount = allTasksForStaff.filter(t => {
      if (t.done) return false;
      if (Array.isArray(t.staff)) return t.staff.some(s => s.toLowerCase() === staff.name.toLowerCase());
      return t.staff && t.staff.toLowerCase() === staff.name.toLowerCase();
    }).length;

    return (
      '<div class="staff-card" id="staff-row-' + staff.id + '">' +
        '<div class="staff-avatar">' + initials + '</div>' +
        '<div class="staff-body">' +
          '<div class="staff-name">' + staff.name + '</div>' +
          '<div class="staff-meta">' +
            '<span class="staff-meta-item">&#128188; ' + (staff.role || '—') + '</span>' +
            '<span class="staff-meta-item">&#128222; ' + (staff.contact || '—') + '</span>' +
            '<span class="staff-meta-item">&#9993; ' + (staff.email || '—') + '</span>' +
            '<span class="staff-status-badge ' + (staff.status || 'active') + '">' + (staff.status || 'active') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="staff-actions">' +
          '<button class="action-btn tasks-btn" title="View tasks (' + assignedCount + ')" onclick="viewStaffTasks(\'' + staff.id + '\')">&#10003; ' + assignedCount + '</button>' +
          '<button class="action-btn" title="Edit" onclick="startEditStaff(\'' + staff.id + '\')">&#9998;</button>' +
          '<button class="action-btn" title="Delete" onclick="deleteStaff(\'' + staff.id + '\')">&#10005;</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');
};

// ── Add / Edit submit ──────────────────────────────────
window.submitStaff = async function () {
  const name    = document.getElementById("staffName").value.trim();
  const role    = document.getElementById("staffRole").value.trim();
  const contact = document.getElementById("staffContact").value.trim();
  const email   = document.getElementById("staffEmail").value.trim();
  const status  = document.getElementById("staffStatus").value;
  const editId  = document.getElementById("editStaffId").value;
  const msg     = document.getElementById("staffMessage");

  if (!name || !role) {
    msg.textContent = "Name and role are required.";
    msg.className = "error";
    return;
  }

  try {
    if (editId) {
      await updateDoc(doc(db, "staffs", editId), { name, role, contact, email, status });
    } else {
      await addDoc(collection(db, "staffs"), { name, role, contact, email, status });
    }
    const successText = editId ? "Staff updated." : "Staff added.";
    resetStaffForm();
    msg.textContent = successText;
    msg.className = "success";
    setTimeout(() => { msg.textContent = ""; msg.className = ""; }, 2500);
  } catch (e) {
    msg.textContent = "Something went wrong.";
    msg.className = "error";
    console.error(e);
  }
};

// ── Edit: prefill form ─────────────────────────────────
window.startEditStaff = function (id) {
  const staff = allStaffs.find(s => s.id === id);
  if (!staff) return;

  document.getElementById("editStaffId").value          = id;
  document.getElementById("staffName").value            = staff.name;
  document.getElementById("staffRole").value            = staff.role || "";
  document.getElementById("staffContact").value         = staff.contact || "";
  document.getElementById("staffEmail").value           = staff.email || "";
  document.getElementById("staffStatus").value          = staff.status || "active";
  document.getElementById("staffFormTitle").textContent = "Edit Staff";
  document.getElementById("staffSubmitBtn").textContent = "Save Changes";
  document.getElementById("staffCancelBtn").classList.remove("hidden");

  document.getElementById("staffName").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("staffName").focus();
};

// ── Cancel edit ────────────────────────────────────────
window.cancelEditStaff = function () {
  resetStaffForm();
};

function resetStaffForm() {
  document.getElementById("editStaffId").value          = "";
  document.getElementById("staffName").value            = "";
  document.getElementById("staffRole").value            = "";
  document.getElementById("staffContact").value         = "";
  document.getElementById("staffEmail").value           = "";
  document.getElementById("staffStatus").value          = "active";
  document.getElementById("staffFormTitle").textContent = "Add Staff";
  document.getElementById("staffSubmitBtn").textContent = "+ Add Staff";
  document.getElementById("staffCancelBtn").classList.add("hidden");
}

// ── Soft delete ────────────────────────────────────────
window.deleteStaff = async function (id) {
  await updateDoc(doc(db, "staffs", id), { deleted: true });
};

// ── View assigned tasks modal ──────────────────────────
window.viewStaffTasks = function (id) {
  const staff = allStaffs.find(s => s.id === id);
  if (!staff) return;

  const today = new Date(); today.setHours(0,0,0,0);
  const assigned = allTasksForStaff.filter(t => {
    if (Array.isArray(t.staff)) return t.staff.some(s => s.toLowerCase() === staff.name.toLowerCase());
    return t.staff && t.staff.toLowerCase() === staff.name.toLowerCase();
  });

  document.getElementById("staffTasksTitle").textContent = staff.name + " — Assigned Tasks";

  const listEl = document.getElementById("staffTasksList");

  if (assigned.length === 0) {
    listEl.innerHTML = '<div class="list-empty">No tasks assigned to this staff.</div>';
  } else {
    const sorted = [...assigned].sort((a, b) => {
      if (a.done !== b.done) return a.done ? 1 : -1;
      return (a.dueDate || "9999") < (b.dueDate || "9999") ? -1 : 1;
    });

    listEl.innerHTML = sorted.map(task => {
      const dueDate    = task.dueDate ? new Date(task.dueDate + "T00:00:00") : null;
      const isOverdue  = !task.done && dueDate && dueDate < today;
      const isDueToday = !task.done && dueDate && dueDate.getTime() === today.getTime();
      const dueFmt     = dueDate
        ? dueDate.toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" })
        : "—";

      return (
        '<div class="task-item ' + (task.done ? 'done' : '') + ' ' + (isDueToday ? 'due-today' : '') + '">' +
          '<div class="task-check" style="pointer-events:none;">' + (task.done ? '✓' : '') + '</div>' +
          '<div class="task-body">' +
            '<div class="task-title-text">' + task.title + '</div>' +
            '<div class="task-meta">' +
              (isDueToday ? '<span class="due-today-badge">&#9888; Due Today</span>' : '') +
              '<span class="task-meta-item ' + (isOverdue ? 'overdue' : '') + '">&#128197; ' + dueFmt + (isOverdue ? ' · overdue' : '') + '</span>' +
              '<span class="priority-badge ' + (task.priority || 'medium') + '">' + (task.priority || 'medium') + '</span>' +
            '</div>' +
          '</div>' +
        '</div>'
      );
    }).join('');
  }

  document.getElementById("staffTasksModal").classList.remove("hidden");
};

window.closeStaffTasks = function () {
  document.getElementById("staffTasksModal").classList.add("hidden");
};

// Close modal on backdrop click
document.getElementById("staffTasksModal")?.addEventListener("click", function (e) {
  if (e.target === this) closeStaffTasks();
});