import { db } from "./firebase.js";
import {
  collection,
  addDoc,
  onSnapshot,
  doc,
  updateDoc,
  serverTimestamp,
  query,
  orderBy,
  where
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

// ── State ──────────────────────────────────────────────
let allTools      = [];
let allStaffNames = [];
let toolsHistory  = [];

// ── Real-time listener: tools ──────────────────────────
onSnapshot(collection(db, "tools"), (snapshot) => {
  allTools = snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(t => !t.deleted);

  updateToolStats();
  renderTools();
});

// ── Real-time listener: staffs (for borrow dropdown) ──
onSnapshot(collection(db, "staffs"), (snapshot) => {
  allStaffNames = snapshot.docs
    .map(d => d.data())
    .filter(s => !s.deleted && s.status === "active")
    .map(s => s.name)
    .sort((a, b) => a.localeCompare(b));
});

// ── Real-time listener: tool history ──────────────────
onSnapshot(
  query(collection(db, "toolHistory"), orderBy("timestamp", "desc")),
  (snapshot) => {
    toolsHistory = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    renderToolHistory();
  }
);

// ── Stat cards ─────────────────────────────────────────
function updateToolStats() {
  const totalEl    = document.getElementById("toolStatTotal");
  const availEl   = document.getElementById("toolStatAvailable");
  const borrowedEl = document.getElementById("toolStatBorrowed");
  if (!totalEl || !availEl || !borrowedEl) return;

  totalEl.textContent    = allTools.length;
  availEl.textContent    = allTools.filter(t => t.status === "available").length;
  borrowedEl.textContent = allTools.filter(t => t.status === "borrowed").length;
}

// ── Render tool cards ──────────────────────────────────
window.renderTools = function () {
  const filter   = document.getElementById("toolFilter")?.value || "all";
  const search   = document.getElementById("toolSearch")?.value.toLowerCase() || "";
  const toolList = document.getElementById("toolCardList");
  if (!toolList) return;

  let filtered = allTools;
  if (filter === "available") filtered = allTools.filter(t => t.status === "available");
  if (filter === "borrowed")  filtered = allTools.filter(t => t.status === "borrowed");
  if (filter === "good")      filtered = allTools.filter(t => t.condition === "good");
  if (filter === "fair")      filtered = allTools.filter(t => t.condition === "fair");
  if (filter === "poor")      filtered = allTools.filter(t => t.condition === "poor");

  if (search) {
    filtered = filtered.filter(t =>
      t.name.toLowerCase().includes(search) ||
      (t.category || "").toLowerCase().includes(search)
    );
  }

  filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));

  if (filtered.length === 0) {
    toolList.innerHTML = '<div class="list-empty">No tools found.</div>';
    return;
  }

  toolList.innerHTML = `
    <table class="tools-table">
      <thead>
        <tr>
          <th>Tool</th>
          <th>Category</th>
          <th>Qty</th>
          <th>Condition</th>
          <th>Status</th>
          <th>Borrowed by</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${filtered.map(tool => {
          const isBorrowed = tool.status === "borrowed";
          return `
            <tr id="tool-row-${tool.id}">
              <td><div class="tool-name">${tool.name}</div></td>
              <td>
                <span class="tool-category-badge">${tool.category || "—"}</span>
              </td>
              <td>
                <span class="qty-badge ${window.qtyClass ? window.qtyClass(tool.quantity ?? 0) : ''}">
                  ${tool.quantity ?? 0}
                </span>
              </td>
              <td>
                <span class="condition-badge ${tool.condition || 'good'}">${tool.condition || 'good'}</span>
              </td>
              <td>
                <span class="tool-status-badge ${isBorrowed ? 'borrowed' : 'available'}">
                  ${isBorrowed ? 'borrowed' : 'available'}
                </span>
              </td>
              <td class="tool-borrower-cell">
                ${isBorrowed
                  ? `<span class="tool-borrower">${tool.borrowedBy || '—'}</span>`
                  : '<span style="color:var(--text-muted)">—</span>'
                }
              </td>
              <td>
                <div class="row-actions">
                  ${isBorrowed
                    ? `<button class="action-btn return-btn" title="Return tool" onclick="returnTool('${tool.id}')">↩ Return</button>`
                    : `<button class="action-btn borrow-btn" title="Borrow tool" onclick="openBorrowModal('${tool.id}')">↗ Borrow</button>`
                  }
                  <button class="action-btn" title="Edit" onclick="startEditTool('${tool.id}')">✎</button>
                  <button class="action-btn" title="Delete" onclick="deleteTool('${tool.id}')">✕</button>
                </div>
              </td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
};

// ── Render history log ─────────────────────────────────
function renderToolHistory() {
  const historyEl = document.getElementById("toolHistoryList");
  if (!historyEl) return;

  const filter = document.getElementById("historyFilter")?.value || "all";
  let filtered = toolsHistory;
  if (filter === "borrowed") filtered = toolsHistory.filter(h => h.action === "borrowed");
  if (filter === "returned") filtered = toolsHistory.filter(h => h.action === "returned");

  // Update history stat
  const histStatEl = document.getElementById("toolStatHistory");
  if (histStatEl) histStatEl.textContent = toolsHistory.length;

  if (filtered.length === 0) {
    historyEl.innerHTML = '<div class="list-empty">No history yet.</div>';
    return;
  }

  historyEl.innerHTML = `
    <table class="records-table">
      <thead>
        <tr>
          <th>Tool</th>
          <th>Action</th>
          <th>Staff</th>
          <th>Date &amp; Time</th>
        </tr>
      </thead>
      <tbody>
        ${filtered.map(entry => {
          const ts = entry.timestamp?.toDate?.();
          const dateFmt = ts
            ? ts.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
              + " · "
              + ts.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
            : "—";

          return `
            <tr>
              <td>${entry.toolName || "—"}</td>
              <td>
                <span class="rec-status-badge ${entry.action === 'borrowed' ? 'active' : 'done'}">
                  ${entry.action}
                </span>
              </td>
              <td style="color:var(--text-secondary)">${entry.staff || "—"}</td>
              <td style="font-family:var(--font-mono);font-size:12px;color:var(--text-secondary)">${dateFmt}</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;
}

// ── Add / Edit submit ──────────────────────────────────
window.submitTool = async function () {
  const name      = document.getElementById("toolName").value.trim();
  const category  = document.getElementById("toolCategory").value;
  const condition = document.getElementById("toolCondition").value;
  const quantity  = parseInt(document.getElementById("toolQty").value) || 0;
  const editId    = document.getElementById("editToolId").value;
  const msg       = document.getElementById("toolMessage");

  if (!name) {
    msg.textContent = "Tool name is required.";
    msg.className = "error";
    return;
  }

  try {
    if (editId) {
      await updateDoc(doc(db, "tools", editId), { name, category, condition, quantity });
    } else {
      await addDoc(collection(db, "tools"), {
        name, category, condition, quantity,
        status: "available",
        borrowedBy: null,
        borrowedAt: null
      });
    }
    const successText = editId ? "Tool updated." : "Tool added.";
    resetToolForm();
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
window.startEditTool = function (id) {
  const tool = allTools.find(t => t.id === id);
  if (!tool) return;

  document.getElementById("editToolId").value          = id;
  document.getElementById("toolName").value            = tool.name;
  document.getElementById("toolCategory").value        = tool.category || "";
  document.getElementById("toolCondition").value       = tool.condition || "good";
  document.getElementById("toolQty").value             = tool.quantity ?? "";
  document.getElementById("toolFormTitle").textContent = "Edit Tool";
  document.getElementById("toolSubmitBtn").textContent = "Save Changes";
  document.getElementById("toolCancelBtn").classList.remove("hidden");

  document.getElementById("toolName").scrollIntoView({ behavior: "smooth", block: "center" });
  document.getElementById("toolName").focus();
};

window.cancelEditTool = function () {
  resetToolForm();
};

function resetToolForm() {
  document.getElementById("editToolId").value          = "";
  document.getElementById("toolName").value            = "";
  document.getElementById("toolCategory").value        = "";
  document.getElementById("toolCondition").value       = "good";
  document.getElementById("toolQty").value             = "";
  document.getElementById("toolFormTitle").textContent = "Add Tool";
  document.getElementById("toolSubmitBtn").textContent = "+ Add Tool";
  document.getElementById("toolCancelBtn").classList.add("hidden");
}

// ── Soft delete ────────────────────────────────────────
window.deleteTool = async function (id) {
  await updateDoc(doc(db, "tools", id), { deleted: true });
};

// ── Borrow modal ───────────────────────────────────────
let currentBorrowId = null;

window.openBorrowModal = function (id) {
  currentBorrowId = id;
  const tool = allTools.find(t => t.id === id);
  if (!tool) return;

  document.getElementById("borrowModalToolName").textContent = tool.name;

  // Populate staff select
  const sel = document.getElementById("borrowStaffSelect");
  sel.innerHTML = '<option value="">Select staff member…</option>'
    + allStaffNames.map(n => `<option value="${n}">${n}</option>`).join('');

  document.getElementById("borrowModal").classList.remove("hidden");
};

window.closeBorrowModal = function () {
  currentBorrowId = null;
  document.getElementById("borrowModal").classList.add("hidden");
  document.getElementById("borrowModalMsg").textContent = "";
};

window.confirmBorrow = async function () {
  const staff = document.getElementById("borrowStaffSelect").value;
  const msg   = document.getElementById("borrowModalMsg");

  if (!staff) {
    msg.textContent = "Please select a staff member.";
    msg.className = "error";
    return;
  }

  const tool = allTools.find(t => t.id === currentBorrowId);
  if (!tool) return;

  try {
    await updateDoc(doc(db, "tools", currentBorrowId), {
      status: "borrowed",
      borrowedBy: staff,
      borrowedAt: serverTimestamp()
    });

    await addDoc(collection(db, "toolHistory"), {
      toolId:    currentBorrowId,
      toolName:  tool.name,
      action:    "borrowed",
      staff,
      timestamp: serverTimestamp()
    });

    closeBorrowModal();
  } catch (e) {
    msg.textContent = "Failed to borrow tool.";
    msg.className = "error";
    console.error(e);
  }
};

// ── Return tool ────────────────────────────────────────
window.returnTool = async function (id) {
  const tool = allTools.find(t => t.id === id);
  if (!tool) return;

  try {
    await updateDoc(doc(db, "tools", id), {
      status:     "available",
      borrowedBy: null,
      borrowedAt: null
    });

    await addDoc(collection(db, "toolHistory"), {
      toolId:    id,
      toolName:  tool.name,
      action:    "returned",
      staff:     tool.borrowedBy || "Unknown",
      timestamp: serverTimestamp()
    });
  } catch (e) {
    console.error("Return failed:", e);
  }
};

// Close borrow modal on backdrop click
document.getElementById("borrowModal")?.addEventListener("click", function (e) {
  if (e.target === this) closeBorrowModal();
});