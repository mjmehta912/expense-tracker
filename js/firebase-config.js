// ============================================
//  firebase-config.js
//  Place your Firebase config here after
//  downloading from Firebase Console
// ============================================

// IMPORTANT: Replace with your own config from Firebase Console
// See README.md for instructions on how to get this file

const firebaseConfig = {
  apiKey: "AIzaSyDHkHKIs7LthF_zGb2C8LVDoZ0hUCLzW10",
  authDomain: "expense-tracker-75e4c.firebaseapp.com",
  projectId: "expense-tracker-75e4c",
  storageBucket: "expense-tracker-75e4c.firebasestorage.app",
  messagingSenderId: "982989424879",
  appId: "1:982989424879:web:a7aaebb7ef1428c276f31a"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth();
const db = firebase.firestore();

// Export for use in other files (window-level for non-module scripts)
window.auth = auth;
window.db = db;
