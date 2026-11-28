# 📱 CelebrateHub Mobile App — End-to-End Testing Guide

Welcome to the end-to-end testing guide for the **CelebrateHub** mobile app!
Follow this checklist directly on your phone step-by-step to test every role, screen, and feature.

---

## ⚡ Pre-requisites & Verification Before You Begin

Before opening the app on your phone, ensure:
1. **Backend Server is running**:
   - Open PowerShell in `server/` and run: `npm run dev`
   - Make sure your database is seeded:
     ```powershell
     npm run seed:admin
     npm run seed:categories
     npm run seed:plans
     ```
2. **Phone & PC on Same Network**:
   - Ensure your phone is on the **same Wi-Fi network** as your PC.
   - Your `app/.env` points to your PC's LAN IP: `http://<YOUR_LAN_IP>:5000` (e.g. `http://192.168.0.102:5000`).

---

## 👥 Test Accounts Reference

| Role | Email | Password | Used For |
|---|---|---|---|
| **Admin** | `superadmin@celebratehub.com` | `Admin@Secure99` | Categories, Plans, Moderation, User management |
| **Customer** | *(You will create during Step 1)* | Your choice | Creating events, guests, gift circles, reviews |
| **Provider** | *(You will create during Step 2)* | Your choice | Receiving leads, submitting quotes, managing services |

---

## 📋 Comprehensive Testing Checklist

---

### Phase 1: Authentication & Onboarding

#### 1.1 Welcome Screen
- [ ] Open app → Observe Welcome screen with role options: **Customer**, **Service Provider**, **Administrator**.
- [ ] Verify UI aesthetics: Dark theme `#120F2B`, glowing cards, clear typography.

#### 1.2 Customer Registration & Email Login
- [ ] Tap **Continue as Customer** → Select **Create account**.
- [ ] Try submitting with empty fields → Verify validation errors appear.
- [ ] Enter:
  - **Full Name**: e.g., `Alice Test`
  - **Email**: e.g., `alice@test.com`
  - **Password**: `TestPass123!` (requires min 8 chars, uppercase, lowercase, number)
- [ ] Tap **Create account** → Verify successful registration and redirect to **Customer Dashboard**.
- [ ] Close the app completely and reopen → Verify **Session Persistence** (you stay logged in).

#### 1.3 Google Sign-In (On Android)
- [ ] Go to Profile tab → Log out.
- [ ] On the Login screen, tap **Continue with Google**.
- [ ] Verify Google authentication prompt opens cleanly without hanging on "Processing your request...".
- [ ] Complete Google sign-in → Verify you are signed in and land on the Dashboard.

#### 1.4 Provider Registration
- [ ] Log out → Choose **Service Provider** → **Create account**.
- [ ] Verify provider fields:
  - Business Name
  - Service Categories (chips loaded dynamically from server)
  - Coverage City / Area
- [ ] Fill details:
  - **Name**: `Bob Caterer`
  - **Email**: `bob@catering.com`
  - **Business**: `Bob Royal Catering`
  - **Category**: Select **Catering** (or Photography)
- [ ] Tap **Register** → Verify provider dashboard loads with provider-specific tabs.

#### 1.5 Admin Login
- [ ] Log out → Select **Administrator** on the Welcome screen.
- [ ] Enter `superadmin@celebratehub.com` / `Admin@Secure99`.
- [ ] Tap **Sign in** → Verify you land on the **Admin Console** with admin stats, categories, plans, and user moderation tabs.

---

### Phase 2: Customer Flows (Event Management)

*Sign in as your **Customer** account (`alice@test.com`).*

#### 2.1 Customer Dashboard Overview
- [ ] Check top summary stats: **My events**, **Bookings**, **Guests** (initially show 0).
- [ ] Verify quick action buttons: **Create Event**, **Browse Services**.

#### 2.2 Create a New Event
- [ ] Tap **+ Create Event**.
- [ ] Step 1 - Basic Info:
  - Event Name: `Sarah's 18th Birthday Party`
  - Event Type: Select `Birthday`
  - Date & Time: Select an upcoming date using the date picker.
- [ ] Step 2 - Location:
  - Enter venue name or test location picker.
- [ ] Step 3 - Services needed:
  - Check **Catering** (matches what our Provider provides!).
  - Set estimated budget: `₹25,000`.
- [ ] Tap **Create Event** → Verify event is created and redirects to Event Details screen.

#### 2.3 Guest List Management
- [ ] Inside your created event, open the **Guests** tab / section.
- [ ] Tap **Add Guest**:
  - Name: `John Doe`
  - Phone or Email: `john@example.com`
- [ ] Tap Save → Verify guest appears with status `Invited` or `Pending`.
- [ ] Update RSVP status (Attending / Declined) → Verify count updates.

#### 2.4 Gift Circle (Crowdfunding / Wishlist)
- [ ] In the event, navigate to **Gift Circle**.
- [ ] Tap **Add Gift**:
  - Title: `Camera Fund`
  - Target Amount: `₹5,000`
  - Description: `Help Sarah get her dream camera!`
- [ ] Save → Verify gift card appears with 0% funded progress bar.
- [ ] Tap **Contribute** (mock or test amount) → Verify progress bar and collected amount update.

---

### Phase 3: Service Provider Flows (Leads & Bookings)

*Log out and sign in as your **Provider** account (`bob@catering.com`).*

#### 3.1 Leads Feed
- [ ] Open the **Leads** tab.
- [ ] Verify the lead generated from Alice's event (`Sarah's 18th Birthday Party - Catering`) appears in the incoming leads list.
- [ ] Check lead details: Event date, budget (`₹25,000`), location, customer name.

#### 3.2 Accept Lead / Submit Quote
- [ ] Tap on the lead.
- [ ] Enter quote / accepted amount: e.g. `₹22,000`.
- [ ] Tap **Accept Lead** / **Send Quote**.
- [ ] Verify lead moves from `Incoming` to `Active Bookings` or `Confirmed`.

#### 3.3 Provider Profile & Business Settings
- [ ] Open **Profile / Business Profile** tab.
- [ ] Edit Bio, Contact Number, Pricing starting rate.
- [ ] Tap **Save Changes** → Pull to refresh and confirm updates persisted.

---

### Phase 4: Subscriptions & Plans

- [ ] Navigate to **Subscriptions** (available in Provider & Customer profiles).
- [ ] Verify plan tiers are displayed:
  - **Free / Basic**
  - **Pro / Club Plan** (Monthly / Yearly toggle).
- [ ] Verify plan features list and pricing display correctly from the database seeds.

---

### Phase 5: Admin Console Flows

*Log out and sign in as **Admin** (`superadmin@celebratehub.com`).*

#### 5.1 Admin Overview
- [ ] Check dashboard metrics: Total users, providers, active events, platform revenue.

#### 5.2 Categories Management
- [ ] Open **Categories** screen.
- [ ] Verify default categories (Catering, Photography, Decoration, Music/DJ, etc.).
- [ ] Tap **Add Category**:
  - Name: `Drone Videography`
  - Slug: `drone-videography`
- [ ] Save → Verify it shows in list.
- [ ] Edit / toggle active status.

#### 5.3 Plans Management
- [ ] Open **Plans** screen.
- [ ] Verify subscription plans can be viewed, enabled/disabled, or edited.

#### 5.4 User & Provider Moderation
- [ ] Open **Users** / **Providers** screen.
- [ ] Search for `bob@catering.com` or `alice@test.com`.
- [ ] View profile details and verification status.

---

### Phase 6: Edge Cases & Quality Verification

- [ ] **Offline / Network Interruption**: Turn off Wi-Fi on phone while in app → verify gentle error banner or retry toast instead of app crash.
- [ ] **Pull to Refresh**: On Dashboard, Events, and Leads screens, pull down to refresh → verify spinner spins and updates data.
- [ ] **Back Navigation**: Test Android hardware back button and in-app `Back` chevron on all nested screens. Verify it returns to previous screen cleanly without jumping back to login.

---

## 🏆 Test Completion Sign-Off

When you have tested all phases:
- [ ] **Customer Flow**: Passed ✅
- [ ] **Provider Flow**: Passed ✅
- [ ] **Admin Flow**: Passed ✅
- [ ] **Google Sign-In**: Passed ✅
