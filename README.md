# 💰 ExpenseTrack – Firebase Setup & Hosting Guide

Complete step-by-step guide to configure Firebase and deploy your app.

---

## 📁 Project Folder Structure

```
expense-app/
├── index.html                  ← Main app (all sections)
├── pages/
│   └── auth.html               ← Login / Register page
├── css/
│   └── style.css               ← All styles (glassmorphism, dark mode, responsive)
├── js/
│   ├── firebase-config.js      ← 🔥 YOUR CONFIG GOES HERE
│   ├── app.js                  ← Core app: drawer, navigation, theme
│   ├── auth.js                 ← Login & register logic
│   ├── dashboard.js            ← Dashboard stats + settings
│   ├── expenses.js             ← Expense CRUD
│   └── masters.js              ← Categories / Paid By / Types CRUD
├── firebase.json               ← Firebase hosting config
├── firestore.rules             ← Firestore security rules
├── firestore.indexes.json      ← Firestore indexes
└── README.md                   ← This file
```

---

## 🔥 STEP 1 — Create Firebase Project

1. Go to **https://console.firebase.google.com**
2. Click **"Add project"**
3. Enter project name: `expense-tracker` (or any name)
4. Disable Google Analytics (optional) → **Create project**

---

## 🔑 STEP 2 — Download Firebase Config JSON

### How to get your config:

1. In Firebase Console → click **⚙️ Project Settings** (gear icon, top left)
2. Scroll down to **"Your apps"** section
3. Click **"</> Web"** icon to add a web app
4. Register app name: `ExpenseTrack` → click **Register app**
5. You'll see a config block like this:

```javascript
const firebaseConfig = {
  apiKey:            "AIzaSy...",
  authDomain:        "your-project.firebaseapp.com",
  projectId:         "your-project",
  storageBucket:     "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId:             "1:123456789:web:abc123"
};
```

6. **Copy these values** into `js/firebase-config.js`

> ⚠️ **Never commit this file to public GitHub** — add `js/firebase-config.js` to `.gitignore`

---

## 🔐 STEP 3 — Enable Firebase Authentication

1. Firebase Console → **Authentication** (left sidebar)
2. Click **"Get started"**
3. Under **Sign-in method** tab → Click **Email/Password**
4. Toggle **Enable** → **Save**

---

## 🗄️ STEP 4 — Create Firestore Database

1. Firebase Console → **Firestore Database**
2. Click **"Create database"**
3. Select **"Start in production mode"** → Next
4. Choose your region (e.g., `asia-south1` for India) → **Enable**

### Collections that will be auto-created by the app:

| Collection   | Description                        | Key Fields |
|-------------|-------------------------------------|------------|
| `users`      | User profile data                  | uid, name, email, theme |
| `expenses`   | All expense entries                | uid, date, amount, description, categoryId, paidById, typeId |
| `categories` | Expense categories (Food, Travel…) | uid, name, icon |
| `paid_by`    | Who paid (Self, UPI, Card…)        | uid, name, icon |
| `types`      | Expense types (Personal, Business) | uid, name, icon |

### Document ID:
- All documents use **auto-generated Firebase IDs**
- The `uid` field in each document links it to the logged-in user

---

## 📏 STEP 5 — Deploy Firestore Rules

The `firestore.rules` file ensures users can **only access their own data**.

Deploy via command (see Step 7) or manually:
1. Firebase Console → Firestore → **Rules tab**
2. Copy content from `firestore.rules` → **Publish**

---

## 💻 STEP 6 — Install Firebase CLI on Mac

```bash
# Install Node.js first if not installed
# https://nodejs.org/

# Install Firebase CLI globally
npm install -g firebase-tools

# Verify installation
firebase --version
```

---

## 🚀 STEP 7 — Login & Initialize Firebase (One Time)

```bash
# Login to Firebase with your Google account
firebase login

# Navigate to your project folder
cd /path/to/expense-app

# Initialize Firebase (IMPORTANT: use dot . to use current folder)
firebase init

# You'll be prompted:
# ✅ Select features: use SPACE to select
#    ◉ Firestore
#    ◉ Hosting
# → Press ENTER

# Select your Firebase project from list
# (or create new one)

# Firestore Rules file? → firestore.rules (press ENTER)
# Firestore indexes file? → firestore.indexes.json (press ENTER)

# What do you want to use as your public directory? → . (TYPE DOT, press ENTER)
# Configure as single-page app? → N (press ENTER)
# Set up automatic builds with GitHub? → N (press ENTER)
# ⚠️ File index.html already exists. Overwrite? → N (IMPORTANT: type N!)
```

---

## 📤 STEP 8 — Deploy Everything

```bash
# Deploy Firestore rules + indexes + hosting all at once
firebase deploy

# OR deploy individually:
firebase deploy --only firestore:rules     # Just security rules
firebase deploy --only firestore:indexes   # Just indexes
firebase deploy --only hosting             # Just the website
```

After deploy, you'll get a URL like:
```
https://your-project-id.web.app
```

---

## 🔄 Re-deploy After Changes

```bash
# Every time you update any file:
firebase deploy --only hosting

# If you updated firestore.rules:
firebase deploy --only firestore:rules

# Full redeploy:
firebase deploy
```

---

## 🛠️ All Commands Summary

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login
firebase login

# Navigate to project
cd /path/to/expense-app

# Initialize (first time only)
firebase init

# Preview locally before deploying
firebase serve --only hosting

# Deploy
firebase deploy

# View your hosted app
firebase open hosting:site

# See deploy history
firebase hosting:channel:list

# Logout
firebase logout
```

---

## 🗂️ Firestore Collection Rules Summary

Each collection has these security rules:
- ✅ **Read**: Only if `request.auth.uid == resource.data.uid`
- ✅ **Create**: Only if `request.auth.uid == request.resource.data.uid`
- ✅ **Update/Delete**: Only if `request.auth.uid == resource.data.uid`
- ❌ **Unauthenticated**: No access to anything

---

## 🌐 Firestore Indexes Required

The app uses compound queries that require Firestore indexes.
Deploy `firestore.indexes.json` via `firebase deploy` — this auto-creates:

| Collection   | Fields Indexed          |
|-------------|--------------------------|
| `expenses`   | uid (ASC) + date (DESC) |
| `categories` | uid (ASC) + name (ASC)  |
| `paid_by`    | uid (ASC) + name (ASC)  |
| `types`      | uid (ASC) + name (ASC)  |

---

## ❓ Troubleshooting

**"Missing or insufficient permissions"**
→ Deploy `firestore.rules`: `firebase deploy --only firestore:rules`

**"Index not found" error in console**
→ Deploy indexes: `firebase deploy --only firestore:indexes`
→ Or click the link in the error message (auto-creates the index)

**White screen / redirect loop**
→ Check `js/firebase-config.js` has correct values

**"firebase: command not found"**
→ Run: `npm install -g firebase-tools` again

**Port already in use for local preview**
→ Run: `firebase serve --port 5001`

---

## 📱 App Features

- ✅ Login / Register with email & password
- ✅ Glassmorphism UI + animated background
- ✅ Dark / Light theme (saved per user)
- ✅ Responsive drawer navigation
- ✅ Dashboard with stats (total, monthly, today)
- ✅ Expense CRUD with date picker (defaults to today)
- ✅ Dynamic dropdowns: Category, Paid By, Type
- ✅ Masters CRUD: Categories, Paid By, Types
- ✅ Change password from Settings
- ✅ Toast notifications
- ✅ All data is user-isolated (secure)
