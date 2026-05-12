import { auth, db } from "./firebase.js";
import { signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";

import {
  collection,
  addDoc,
  onSnapshot,
  getDoc,
  doc,
  updateDoc,
  deleteDoc,
  increment
} from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

const listDiv = document.getElementById("list");


// 🔐 PROTECT PAGE
onAuthStateChanged(auth, (user) => {
  if (!user) {
    window.location.href = "index.html";
  }
});


// ➕ ADD ITEM
window.addItem = async function () {
  const nameInput = document.getElementById("itemName");
  const qtyInput  = document.getElementById("itemQty");
  const msg       = document.getElementById("addMessage");

  const name = nameInput.value.trim();
  const qty  = Number(qtyInput.value);

  if (!name || !qty || qty < 0) {
    msg.textContent = "Please fill in all fields.";
    msg.className = "error";
    return;
  }

  try {
    await addDoc(collection(db, "items"), { name, quantity: qty });
    nameInput.value = "";
    qtyInput.value  = "";
    msg.textContent = "Item added.";
    msg.className = "success";
    setTimeout(() => { msg.textContent = ""; msg.className = ""; }, 2500);
  } catch (e) {
    msg.textContent = "Failed to add item.";
    msg.className = "error";
    console.error(e);
  }
};


// 📦 REAL-TIME INVENTORY LIST
onSnapshot(collection(db, "items"), (snapshot) => {
  const items = snapshot.docs
    .map(d => ({ id: d.id, ...d.data() }))
    .filter(i => !i.deleted);
  // Update stat cards
  if (window.updateStats) window.updateStats(items.map(i => ({ qty: i.quantity })));

  if (items.length === 0) {
    listDiv.innerHTML = `<div class="list-empty">No items yet — add one to get started.</div>`;
    return;
  }

  listDiv.innerHTML = `
    <table class="inventory-table">
      <thead>
        <tr>
          <th>Item</th>
          <th>Quantity</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        ${items.map(item => `
          <tr>
            <td>
              <div class="item-name">${item.name}</div>
            </td>
            <td>
              <span class="qty-badge ${window.qtyClass ? window.qtyClass(item.quantity) : ''}">
                ${item.quantity}
              </span>
            </td>
            <td>
              <div class="row-actions">
                <button class="action-btn" title="Increase" onclick="addStock('${item.id}')">+</button>
                <button class="action-btn" title="Decrease" onclick="removeStock('${item.id}')">−</button>
                <button class="action-btn" title="Delete"   onclick="deleteItem('${item.id}')">✕</button>
              </div>
            </td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
});


// ➕ INCREASE STOCK
window.addStock = async function (id) {
  await updateDoc(doc(db, "items", id), { quantity: increment(1) });
};


// ➖ DECREASE STOCK
window.removeStock = async function (id) {
  const snap = await getDoc(doc(db, "items", id));
  if (!snap.exists() || snap.data().quantity <= 0) return;
  await updateDoc(doc(db, "items", id), { quantity: increment(-1) });
};


// 🗑️ SOFT DELETE
window.deleteItem = async function (id) {
  await updateDoc(doc(db, "items", id), { deleted: true });
};

// 🚪 LOGOUT
window.logout = function () {
  signOut(auth)
    .then(() => { window.location.href = "index.html"; })
    .catch((error) => { console.error("Logout failed:", error); });
};