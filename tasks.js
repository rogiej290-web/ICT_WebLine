import { db } from "./firebase.js";
import {
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

// ── State ──────────────────────────────────────────────
let allTasks        = [];
let allStaffNames   = [];
let selectedStaffs  = [];

// ── Real-time listener: tasks ──────────────────────────
onSnapshot(collection(db, "tasks"), (snapshot) => {
  allTasks = snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(t => !t.deleted);

  notifyDueToday(allTasks);
  updateTaskStats();
  renderTasks();
});

// ── Real-time listener: staffs (for dropdown) ──────────
onSnapshot(collection(db, "staffs"), (snapshot) => {
  allStaffNames = snapshot.docs
    .map(d => d.data())
    .filter(s => !s.deleted && s.status === "active")
    .map(s => s.name)
    .sort((a, b) => a.localeCompare(b));
  renderStaffDropdown();
});

// ── Staff multi-select logic ───────────────────────────
window.toggleStaffDropdown = function () {
  const select   = document.getElementById("staffSelect");
  const dropdown = document.getElementById("staffDropdown");
  const isOpen   = !dropdown.classList.contains("hidden");

  if (isOpen) {
    dropdown.classList.add("hidden");
    select.classList.remove("open");
  } else {
    renderStaffDropdown();
    dropdown.classList.remove("hidden");
    select.classList.add("open");
  }
};

function renderStaffDropdown() {
  const dropdown = document.getElementById("staffDropdown");
  if (!dropdown) return;

  if (allStaffNames.length === 0) {
    dropdown.innerHTML = '<div class="staff-dropdown-empty">No active staff found.</div>';
    return;
  }

  dropdown.innerHTML = allStaffNames.map(name => {
    const isSelected = selectedStaffs.includes(name);
    return (
      '<div class="staff-dropdown-item ' + (isSelected ? 'selected' : '') + '" onclick="toggleStaffSelection(\'' + name.replace(/'/g, "\\'") + '\')">' +
        '<span class="item-check">' + (isSelected ? '✓' : '') + '</span>' +
        name +
      '</div>'
    );
  }).join('');
}

window.toggleStaffSelection = function (name) {
  event.stopPropagation();
  if (selectedStaffs.includes(name)) {
    selectedStaffs = selectedStaffs.filter(s => s !== name);
  } else {
    selectedStaffs.push(name);
  }
  renderStaffTags();
  renderStaffDropdown();
};

window.removeStaffTag = function (name) {
  event.stopPropagation();
  selectedStaffs = selectedStaffs.filter(s => s !== name);
  renderStaffTags();
  renderStaffDropdown();
};

function renderStaffTags() {
  const tagsEl      = document.getElementById("staffSelectTags");
  const placeholder = document.getElementById("staffSelectPlaceholder");
  if (!tagsEl) return;

  // Remove existing tags but keep placeholder
  tagsEl.querySelectorAll(".staff-tag").forEach(t => t.remove());

  if (selectedStaffs.length === 0) {
    if (placeholder) placeholder.style.display = "";
  } else {
    if (placeholder) placeholder.style.display = "none";
    selectedStaffs.forEach(name => {
      const tag = document.createElement("span");
      tag.className = "staff-tag";
      tag.innerHTML = name + '<span class="staff-tag-remove" onclick="removeStaffTag(\'' + name.replace(/'/g, "\\'") + '\')">✕</span>';
      tagsEl.appendChild(tag);
    });
  }
}

// Close dropdown when clicking outside
document.addEventListener("click", function (e) {
  const select   = document.getElementById("staffSelect");
  const dropdown = document.getElementById("staffDropdown");
  if (!select || !dropdown) return;
  if (!select.contains(e.target) && !dropdown.contains(e.target)) {
    dropdown.classList.add("hidden");
    select.classList.remove("open");
  }
});

// ── Stat cards ─────────────────────────────────────────
function updateTaskStats() {
  const totalEl   = document.getElementById("taskStatTotal");
  const doneEl    = document.getElementById("taskStatDone");
  const overdueEl = document.getElementById("taskStatOverdue");
  if (!totalEl || !doneEl || !overdueEl) return;

  const today = new Date(); today.setHours(0,0,0,0);
  totalEl.textContent   = allTasks.length;
  doneEl.textContent    = allTasks.filter(t => t.done).length;
  overdueEl.textContent = allTasks.filter(t => !t.done && t.dueDate && new Date(t.dueDate + "T00:00:00") < today).length;
}

// ── Render list ────────────────────────────────────────
window.renderTasks = function () {
  const filter   = document.getElementById("taskFilter")?.value || "all";
  const taskList = document.getElementById("taskList");
  const today    = new Date(); today.setHours(0,0,0,0);

  let filtered = allTasks;
  if (filter === "pending") filtered = allTasks.filter(t => !t.done);
  if (filter === "done")    filtered = allTasks.filter(t => t.done);

  if (filtered.length === 0) {
    taskList.innerHTML = '<div class="list-empty">No tasks found.</div>';
    return;
  }

  filtered = [...filtered].sort((a, b) => {
    const aDate     = a.dueDate ? new Date(a.dueDate + "T00:00:00") : null;
    const bDate     = b.dueDate ? new Date(b.dueDate + "T00:00:00") : null;
    const aDueToday = !a.done && aDate && aDate.getTime() === today.getTime();
    const bDueToday = !b.done && bDate && bDate.getTime() === today.getTime();
    if (aDueToday !== bDueToday) return aDueToday ? -1 : 1;
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (a.dueDate || "9999") < (b.dueDate || "9999") ? -1 : 1;
  });

  taskList.innerHTML = filtered.map(task => {
    const dueDate    = task.dueDate ? new Date(task.dueDate + "T00:00:00") : null;
    const isOverdue  = !task.done && dueDate && dueDate < today;
    const isDueToday = !task.done && dueDate && dueDate.getTime() === today.getTime();
    const dueFmt     = dueDate
      ? dueDate.toLocaleDateString("en-GB", { day:"2-digit", month:"short", year:"numeric" })
      : "—";

    // staff is now an array
    const staffList = Array.isArray(task.staff)
      ? task.staff.join(", ")
      : (task.staff || "—");

    return (
      '<div class="task-item ' + (task.done ? 'done' : '') + ' ' + (isDueToday ? 'due-today' : '') + '" id="task-row-' + task.id + '">' +
        '<div class="task-check" onclick="toggleTask(\'' + task.id + '\', ' + task.done + ')" title="Mark complete">' +
          (task.done ? '✓' : '') +
        '</div>' +
        '<div class="task-body">' +
          '<div class="task-title-text">' + task.title + '</div>' +
          '<div class="task-meta">' +
            (isDueToday ? '<span class="due-today-badge">&#9888; Due Today</span>' : '') +
            '<span class="task-meta-item ' + (isOverdue ? 'overdue' : '') + '">&#128197; ' + dueFmt + (isOverdue ? ' · overdue' : '') + '</span>' +
            '<span class="task-meta-item">&#128100; ' + staffList + '</span>' +
            '<span class="priority-badge ' + (task.priority || 'medium') + '">' + (task.priority || 'medium') + '</span>' +
          '</div>' +
        '</div>' +
        '<div class="task-actions">' +
          '<button class="action-btn" title="Edit" onclick="startEditTask(\'' + task.id + '\')">&#9998;</button>' +
          '<button class="action-btn" title="Delete" onclick="deleteTask(\'' + task.id + '\')">&#10005;</button>' +
        '</div>' +
      '</div>'
    );
  }).join('');
};

// ── Due today notification ─────────────────────────────
let notifiedToday = false;

function notifyDueToday(tasks) {
  if (notifiedToday) return;
  const today = new Date(); today.setHours(0,0,0,0);
  const dueTodayTasks = tasks.filter(t => {
    if (t.done || t.deleted || !t.dueDate) return false;
    return new Date(t.dueDate + "T00:00:00").getTime() === today.getTime();
  });

  if (dueTodayTasks.length === 0) return;

  Notification.requestPermission().then(permission => {
    if (permission !== "granted") return;
    dueTodayTasks.forEach(task => {
      const staffLabel = Array.isArray(task.staff) ? task.staff.join(", ") : (task.staff || "staff");
      new Notification("Task Due Today", {
        body: '"' + task.title + '" assigned to ' + staffLabel + ' is due today.',
        icon: "/favicon.ico"
      });
    });
    notifiedToday = true;
  });
}

// ── Add / Edit submit ──────────────────────────────────
window.submitTask = async function () {
  const title    = document.getElementById("taskTitle").value.trim();
  const dueDate  = document.getElementById("taskDue").value;
  const priority = document.getElementById("taskPriority").value;
  const editId   = document.getElementById("editTaskId").value;
  const msg      = document.getElementById("taskMessage");

  if (!title) {
    msg.textContent = "Title is required.";
    msg.className = "error";
    return;
  }

  try {
    if (editId) {
      await updateDoc(doc(db, "tasks", editId), { title, dueDate, staff: selectedStaffs, priority });
    } else {
      await addDoc(collection(db, "tasks"), { title, dueDate, staff: selectedStaffs, priority, done: false });
    }
    const successText = editId ? "Task updated." : "Task added.";
    resetTaskForm();
    msg.textContent = successText;
    msg.className = "success";
    setTimeout(() => { msg.textContent = ""; msg.className = ""; }, 2500);
  } catch (e) {
    msg.textContent = "Something went wrong.";
    msg.className = "error";
    console.error(e);
  }
};

// ── Toggle complete ────────────────────────────────────
window.toggleTask = async function (id, currentDone) {
  await updateDoc(doc(db, "tasks", id), { done: !currentDone });
};

// ── Edit: prefill form ─────────────────────────────────
window.startEditTask = function (id) {
  const task = allTasks.find(t => t.id === id);
  if (!task) return;

  // Restore selected staffs from saved array
  selectedStaffs = Array.isArray(task.staff) ? [...task.staff] : (task.staff ? [task.staff] : []);

  document.getElementById("editTaskId").value           = id;
  document.getElementById("taskTitle").value            = task.title;
  document.getElementById("taskDue").value              = task.dueDate || "";
  document.getElementById("taskPriority").value         = task.priority || "medium";
  document.getElementById("taskFormTitle").textContent  = "Edit Task";
  document.getElementById("taskSubmitBtn").textContent  = "Save Changes";
  document.getElementById("taskCancelBtn").classList.remove("hidden");

  renderStaffTags();
  renderStaffDropdown();

  document.getElementById("taskTitle").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("taskTitle").focus();
};

// ── Cancel edit ────────────────────────────────────────
window.cancelEditTask = function () {
  resetTaskForm();
};

function resetTaskForm() {
  selectedStaffs = [];
  document.getElementById("editTaskId").value           = "";
  document.getElementById("taskTitle").value            = "";
  document.getElementById("taskDue").value              = "";
  document.getElementById("taskPriority").value         = "medium";
  document.getElementById("taskFormTitle").textContent  = "Add Task";
  document.getElementById("taskSubmitBtn").textContent  = "+ Add Task";
  document.getElementById("taskCancelBtn").classList.add("hidden");
  renderStaffTags();
}

// ── Soft delete ────────────────────────────────────────
window.deleteTask = async function (id) {
  await updateDoc(doc(db, "tasks", id), { deleted: true });
};