import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.4/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCIfZLXrwITW6Q8SVD1IUKC-QGsoCA3bLo",
  authDomain: "ict-technical-support-app.firebaseapp.com",
  projectId: "ict-technical-support-app",
  storageBucket: "ict-technical-support-app.firebasestorage.app",
  messagingSenderId: "21835609194",
  appId: "1:21835609194:web:d38c234def1d6c27464613"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);