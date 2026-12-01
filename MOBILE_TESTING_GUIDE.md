# 📱 CelebrateHub — Step-by-Step Testing Guide (one phone)

Follow this guide **from top to bottom** on **one phone**. You'll play every role (admin, vendors, customers) by **signing out and signing in** with different accounts. Each step tells you what to do (▶) and what you should see (✅). Tick the box when it passes.

- Steps marked **💻 PC** are done on your computer (server / Prisma Studio).
- Steps marked **APK only** can't be done in Expo Go; skip them there and do them on the APK.
- If something doesn't match ✅, note the step number and see [Reporting a bug](#reporting-a-bug).

**Time needed:** about 3–4 hours for the full run. You can stop after any Part and continue later.

---

## Part 0 — Before you start

### 0.1 Which app build?

| | Expo Go | Release APK |
|---|---|---|
| Everything except the two rows below | ✅ | ✅ |
| Google sign-in (Part 15) | ❌ | ✅ |
| Paying for a plan with Razorpay (Part 12) | ❌ (use the 💻 PC shortcut given there) | ✅ |
| Map | ✅ usually; if it's blank in Expo Go, test maps on the APK | ✅ if the build had `GOOGLE_MAPS_ANDROID_API_KEY` |

> ⚠️ The app must talk to a server running the **latest code**.
> - **Expo Go** → use your PC's server (steps below).
> - **APK** → the APK talks to the EC2 server, so **deploy the latest server code to EC2 and build a new APK first**. An old APK or old EC2 code will not match this guide.

### 0.2 💻 PC: start the server

The database has already been cleared and seeded with the admin, 15 service categories and 6 plans.

```powershell
cd D:\CelebrateHub\server
npm run dev
```
✅ `CelebrateHub API running on port 5000` and no red errors after ~30 s.

`server/.env` should have **Razorpay TEST keys** (for Part 12) and optionally `GOOGLE_MAPS_API_KEY` and `SUPPORT_WHATSAPP`.

### 0.3 Phone setup

**Expo Go:**
1. 💻 PC: find your PC's Wi-Fi IP (`ipconfig` → IPv4, e.g. `192.168.1.5`).
2. 💻 PC: in `app/.env` set `EXPO_PUBLIC_API_URL=http://192.168.1.5:5000`.
3. Phone and PC on the **same Wi-Fi**.
4. 💻 PC:
   ```powershell
   cd D:\CelebrateHub\app
   npx expo start --go --clear
   ```
5. Phone: open **Expo Go** → scan the QR code.
6. Phone browser: open `http://192.168.1.5:5000/api/health` ✅ shows `"success":true`. *(If not, Windows Firewall is blocking port 5000.)*

**APK:** install the new APK (allow "install unknown apps"; on the Play Protect warning tap **More details → Install anyway**).

### 0.4 Accounts you'll create

The app doesn't send emails, so any made-up emails work. Use password **`Test@1234`** for all of them.

| Name | Email | Role | Notes |
|---|---|---|---|
| Admin | `superadmin@celebratehub.com` / `Admin@Secure99` | Admin | already exists |
| Bob Royal Catering | `bob@test.com` | Vendor | Catering, pinned **near you** |
| Dave Decor & Catering | `dave@test.com` | Vendor | Catering + Decoration, pinned **near you** |
| Far Away Caterers | `far@test.com` | Vendor | Catering, pinned in **another city** |
| Alice | `alice@test.com` | Customer | main customer |
| Carol | `carol@test.com` | Customer | becomes a Club member |
| Eve | `eve@test.com` | Customer | created by admin, deleted later |

**"Another city"** = at least 200 km away, e.g. **Bandra West, Mumbai** (or **Charminar, Hyderabad** if you live in Mumbai).

### 0.5 How to switch accounts

**Profile** (bottom tab) → **Sign out** → on the welcome screen **Continue with email or phone** → enter the email → **Continue** → password → **Sign in**.

---

## Part 1 — Admin: first look

1. [ ] ▶ Open the app.
   ✅ Splash screen, then the Welcome screen. No red error screen.
2. [ ] ▶ Sign in as **Admin**.
   ✅ Admin console with stats (all 0) and an **Administration** menu: Users, Vendor verification, Categories, Plans & pricing.
3. [ ] ▶ **Categories**.
   ✅ 15 categories (Venue, Catering, Photography, … Decoration …), each with 0 vendors / 0 events.
4. [ ] ▶ Add category `Drone Videography` → save → switch it **off** → switch it **on**.
   ✅ It appears and its status toggles.
5. [ ] ▶ **Plans & pricing**.
   ✅ 6 plans: Starter Provider (₹0), Growth Pro Monthly (₹999), Growth Pro Annual (₹9,990), Standard Member (₹0), Celebrate Club Monthly (₹399), Celebrate Club Annual (₹3,499).
6. [ ] ▶ **Users** → create a user: name `Eve`, email `eve@test.com`, password `Test@1234`, role **Customer**.
   ✅ Eve appears in the list.
7. [ ] ▶ On your own admin account open the ⋯ menu → **Mark as suspended** (or **Delete**).
   ✅ Blocked: "Cannot change your own status" / "Cannot delete your own account".
8. [ ] ▶ Sign out.

---

## Part 2 — Create three vendors

### 2.1 Bob (near you)

1. [ ] ▶ **Continue with email or phone** → `bob@test.com` → Continue.
   ✅ "Create your account" (new user).
2. [ ] ▶ Type password `abc`.
   ✅ Checklist shows what's missing (8+ characters, uppercase, number); can't continue.
3. [ ] ▶ Name `Bob`, password `Test@1234` → **Create account**.
   ✅ Choice screen: "I'm planning an event" / "I offer event services".
4. [ ] ▶ **I offer event services** → Step 1: business name `Bob Royal Catering`, phone (any 10 digits), about text, starting price `15000`.
5. [ ] ▶ Tap **Continue** without picking a location.
   ✅ Error: "Pin your business location on the map".
6. [ ] ▶ Tap **Pick on map**.
   ✅ Map of India; message "Tap the map to drop a pin"; **Confirm service area** is grey.
7. [ ] ▶ In search type 2 letters.
   ✅ No suggestions yet (search starts at 3 letters).
8. [ ] ▶ Type your area name (e.g. `Kukatpally`).
   ✅ Suggestions appear within about a second.
9. [ ] ▶ Tap a suggestion.
   ✅ Red pin drops there, map zooms in, address box is filled.
10. [ ] ▶ Drag the pin a little.
    ✅ "Finding the address…" then the address updates.
11. [ ] ▶ Tap somewhere else on the map.
    ✅ Pin jumps there; address updates.
12. [ ] ▶ Tap **My location** → **Deny** the permission.
    ✅ Friendly message, no crash.
13. [ ] ▶ Tap **My location** again → **Allow**.
    ✅ Pin moves to where you are.
14. [ ] ▶ Choose radius **25**.
    ✅ A red circle shows the 25 km area; the map zooms to fit it.
15. [ ] ▶ Add ` - Office` to the end of the address text → **Confirm service area**.
    ✅ Back on the form with "Pinned on map · 25 km travel radius".
16. [ ] ▶ Continue → Step 2: select **Catering** → **Create business profile** → **Go to dashboard**.
    ✅ Vendor home with the warning **"Your business is in review"**.
17. [ ] ▶ Open **Enquiries**.
    ✅ Empty, with the message "Your business is in review…".
18. [ ] ▶ Sign out.

### 2.2 Dave (near you)

1. [ ] ▶ Sign up `dave@test.com` / `Test@1234`, name `Dave` → **I offer event services**.
2. [ ] ▶ Business name `Dave Decor & Catering`, phone → **Pick on map** → **My location** → radius **25** → confirm.
3. [ ] ▶ Step 2: select **Catering** and **Decoration** → create → dashboard.
   ✅ "Your business is in review".
4. [ ] ▶ Sign out.

### 2.3 Far Away (another city)

1. [ ] ▶ Sign up `far@test.com` / `Test@1234`, name `Farhan` → **I offer event services**.
2. [ ] ▶ Business name `Far Away Caterers` → **Pick on map** → search `Bandra West Mumbai` (or your "another city") → pick it → radius **25** → confirm.
3. [ ] ▶ Step 2: **Catering** → create → dashboard.
4. [ ] ▶ Sign out.

---

## Part 3 — Admin: verify the vendors

1. [ ] ▶ Sign in as **Admin** → **Vendor verification**.
   ✅ Pending tab shows 3 vendors; header says "3 awaiting review".
2. [ ] ▶ Open **Bob Royal Catering**.
   ✅ Email and phone (with email/call buttons), service area, pricing, rating. **The Services chips and the About text are dark and easy to read.**
3. [ ] ▶ Type an admin note `Checked documents` → **Verify** → confirm.
   ✅ "Status updated"; Bob moves to the **Verified** tab.
4. [ ] ▶ Verify **Dave** and **Far Away** too.
   ✅ Pending tab is empty ("verification queue is clear").
5. [ ] ▶ **Users** → filter by role.
   ✅ Admin, 3 vendors, Eve.
6. [ ] ▶ Sign out.
7. [ ] ▶ Sign in as **Bob** → tap the **bell**.
   ✅ Notification "Your business is verified". *(The admin note is not shown — it's internal.)*
8. [ ] ▶ Open **Enquiries**.
   ✅ Empty "No new enquiries", and a banner **"0 of 5 free enquiries used this month"** with **Upgrade**.
9. [ ] ▶ Sign out.

---

## Part 4 — Customer Alice: events

1. [ ] ▶ Sign up `alice@test.com` / `Test@1234`, name `Alice` → **I'm planning an event**.
   ✅ Customer home: Events / Bookings / Guests (all 0), **Plan an event**, Invite guests, Gift registry, Celebrate Club.
2. [ ] ▶ Close the app completely (swipe it away) → open it again.
   ✅ Still signed in as Alice.

### 4.1 Event 1 — "Alice's Birthday" (near you)

3. [ ] ▶ **Plan an event** → tap **Next** without choosing a type.
   ✅ "Choose a type".
4. [ ] ▶ **Birthday** → Next → leave date and venue empty → Next.
   ✅ "Date is required" and "Please choose the venue on the map".
5. [ ] ▶ Open the date picker.
   ✅ The earliest date you can pick is **tomorrow**.
6. [ ] ▶ Title `Alice's Birthday`, date **7 days from today**, guest count `80`.
7. [ ] ▶ Tap **Venue** → search a function hall or landmark **near you** (within ~20 km of where you pinned Bob) → pick it → **Use this location**.
   ✅ Venue shows the address and "Pinned on map · tap to change".
8. [ ] ▶ Next → select **Catering** and **Decoration** → budget min `50000`, max `20000` → **Next**.
   ✅ "Check your budget: The minimum budget can't be more than the maximum budget." You stay on this step.
9. [ ] ▶ Change budget to `20000` – `50000` → Next → review the summary → **Create event**.
   ✅ "Event created" → event page with Catering and Decoration waiting for vendors.
10. [ ] ▶ Look at the venue card.
    ✅ Map preview with a red pin, **Directions** and **Share** buttons.
11. [ ] ▶ Tap **Directions**.
    ✅ Google Maps opens with directions to the venue. Come back to the app.
12. [ ] ▶ Tap **Share**.
    ✅ Share sheet with the address and a maps link. Cancel it.
13. [ ] ▶ **Change venue** → drag the pin a little → **Use this location**.
    ✅ "Venue Updated"; the map preview updates.
14. [ ] ▶ **Add service** → **Photography**.
    ✅ Photography added.
15. [ ] ▶ Remove **Photography** (✕) → confirm.
    ✅ Removed.

### 4.2 Event 2 — "Mumbai Wedding" (in Far Away's city)

16. [ ] ▶ Back to home → **Plan an event** → **Wedding**, title `Mumbai Wedding`, date **14 days from today**, venue: search `Juhu Beach Mumbai` (or a place in your "another city") → **Catering** → create.
    ✅ Event created.

### 4.3 Guests (on Event 1)

17. [ ] ▶ Open **Alice's Birthday** → Guests → **Add guest**. Tap **Full Name**, then **Phone**, then **Email**.
    ✅ **The form moves up above the keyboard; you can always see the field you're typing in.**
18. [ ] ▶ Leave the name empty.
    ✅ **Add guest** button is disabled.
19. [ ] ▶ Name `Ramesh`, your **own WhatsApp number**, email `abc` → Add guest.
    ✅ Error about the email. Fix it to `ramesh@test.com` → added.
20. [ ] ▶ Check the guests header.
    ✅ "**1 of 50 guests** • 0 invited"; Ramesh shows **PENDING**.
21. [ ] ▶ Add guest `Sita` with **no phone**.
22. [ ] ▶ Tap the WhatsApp icon next to **Sita**.
    ✅ "Missing Phone" message.
23. [ ] ▶ Tap the WhatsApp icon next to **Ramesh**.
    ✅ WhatsApp opens with a personalised invitation (name, date, venue) and a **blue, tappable link**. Send it to yourself, then come back.
    ✅ Ramesh is now **SENT**; header "1 invited".
24. [ ] ▶ Tap the **SMS** icon next to Ramesh.
    ✅ Messages app opens with the invitation. Go back without sending.
25. [ ] ▶ **Share invitation**.
    ✅ Invitation card preview → share options. Close it.
26. [ ] ▶ Remove **Sita** (✕) → confirm.
    ✅ Removed; counts update.

### 4.4 Gift registry (on Event 1)

27. [ ] ▶ **Gift registry** → **Add gift** → wishlist item `Mom's Saree` (with the apostrophe), target `5000`, store link `not a link`.
    ✅ Error: must be a valid URL.
28. [ ] ▶ Store link `https://www.amazon.in` → priority **Most Wanted** → **Add to registry**.
    ✅ Added.
29. [ ] ▶ Add a **Group Fund (Chip-In)** `Camera Fund`, target `10000`.
    ✅ Added with 0% funded.
30. [ ] ▶ Add a wishlist item `Coffee Mug`.
31. [ ] ▶ Tap **Share link** → WhatsApp → send to yourself.
    ✅ The link is **blue and tappable** (looks like `http://54-252-247-23.sslip.io:5000/registry/...` or your server's address).

**Now be a guest (still on the same phone, in the browser; no login needed):**

32. [ ] ▶ In WhatsApp, tap the link (it opens in Chrome). Then **long-press the link → open it in a second Chrome tab** too, so you have two tabs.
    ✅ Registry page with title, host Alice, date, venue, **Map ↗**, the three items.
33. [ ] ▶ Tab 1: `Mom's Saree` → **Promise this Gift** → name `Uncle Raju` → submit.
    ✅ Works (the apostrophe doesn't break it); confetti; card shows "Promised by Uncle Raju".
34. [ ] ▶ Tab 2 (don't refresh): `Mom's Saree` → Promise → name `Aunt Leela` → submit.
    ✅ Message "This gift has already been claimed by someone else".
35. [ ] ▶ Tab 1: `Camera Fund` → **Chip In** → ₹4,000, name `Priya`, blessing `Have a great day!` → send.
    ✅ Thank-you message; fund progress goes up.
36. [ ] ▶ Chip in ₹6,000 more, tick **anonymous**.
    ✅ Fund reaches 100% → button shows **Fully Funded**; the blessing is from "Generous Well-Wisher".
37. [ ] ▶ Send a general blessing (not for an item).
    ✅ Appears under Well-Wishes & Blessings.

**Back in the app as Alice:**

38. [ ] ▶ Tap the **bell**.
    ✅ Notifications for the gift promise and the contributions.
39. [ ] ▶ Gift registry → pull down to refresh.
    ✅ Saree **Claimed**, Camera Fund fully funded, blessings listed.
40. [ ] ▶ On the saree → **Make Available** → confirm.
    ✅ Back to available.
41. [ ] ▶ On a contribution → **Say thanks**.
    ✅ "Thank You Sent"; shows **Thanked**.
42. [ ] ▶ Remove `Coffee Mug` → confirm.
    ✅ Removed.
43. [ ] ▶ Sign out.

---

## Part 5 — Vendors respond to enquiries

### 5.1 Bob

1. [ ] ▶ Sign in as **Bob** → home.
   ✅ New enquiries count shows **1**.
2. [ ] ▶ **Enquiries → Available**.
   ✅ Only **Alice's Birthday · Catering** (date, area, budget ₹20,000–₹50,000). **No customer phone number shown.** The Mumbai Wedding is **not** listed (too far).
3. [ ] ▶ **Accept** → price `22000`, message `Looking forward!` → confirm.
   ✅ "Booking confirmed". **Bookings** tab shows Alice's name and **phone/email**.
4. [ ] ▶ Back on Available.
   ✅ Banner now says **"1 of 5 free enquiries used this month"**.
5. [ ] ▶ Bell.
   ✅ "New Lead: Catering" notification. Tap it → opens Enquiries.
6. [ ] ▶ Sign out.

### 5.2 Dave

7. [ ] ▶ Sign in as **Dave** → **Enquiries → Available**.
   ✅ **Alice's Birthday · Decoration** is listed. Catering is **not** (Bob already took it).
8. [ ] ▶ **History** tab.
   ✅ Alice's Catering enquiry: "Status: Booked by another vendor". No customer contact details.
9. [ ] ▶ Available → Decoration → **Decline** → confirm.
   ✅ Moves to History: "Declined by you".
10. [ ] ▶ Sign out.

### 5.3 Far Away

11. [ ] ▶ Sign in as **Far Away** → **Enquiries → Available**.
    ✅ Only **Mumbai Wedding · Catering** (not Alice's Birthday).
12. [ ] ▶ Accept it with price `90000`.
    ✅ Booking confirmed.
13. [ ] ▶ Sign out.

---

## Part 6 — Customer: bookings & event rules

1. [ ] ▶ Sign in as **Alice** → bell.
   ✅ "Service Provider Confirmed!" notifications. Tap one → opens Events.
2. [ ] ▶ Open **Alice's Birthday**.
   ✅ Catering shows **Bob Royal Catering**, agreed price ₹22,000 and Bob's phone. Decoration still waiting.
3. [ ] ▶ Look under Bob's card.
   ✅ "**You can rate this vendor after the event**" (the event is in the future).
4. [ ] ▶ Try to remove **Catering** (✕).
   ✅ "Can't remove service: a vendor has already been booked…"
5. [ ] ▶ Try to **delete** the event.
   ✅ "Can't delete event: … change its status to Cancelled instead".

### 6.1 Cancelling and re-opening an event

6. [ ] ▶ Create **Event 3**: Other, title `Test Cancel`, date 10 days ahead, venue near you, **Catering** → create.
7. [ ] ▶ Sign out → sign in as **Bob** → Enquiries → accept **Test Cancel · Catering** (price `10000`) → sign out.
8. [ ] ▶ Sign in as **Alice** → open **Test Cancel** → change status to **Cancelled**.
   ✅ Status updates.
9. [ ] ▶ Sign out → sign in as **Bob** → bell.
   ✅ "**Booking cancelled**" notification.
10. [ ] ▶ Enquiries → **Bookings**.
    ✅ Test Cancel is **gone** from Bookings.
11. [ ] ▶ **History**.
    ✅ Test Cancel shows "**Cancelled by customer**".
12. [ ] ▶ Sign out → sign in as **Alice** → **Test Cancel** → status back to **Published**.
    ✅ Status updates. *(Bob's cancelled booking stays cancelled — he was already told.)*
13. [ ] ▶ Create **Event 4** `Delete Me` (any type, near you, **no services**) → open it → **Delete** → confirm.
    ✅ Deleted (no bookings, so it's allowed).
14. [ ] ▶ Sign out.

---

## Part 7 — Vendor business profile & matching rules

### 7.1 Business profile (Bob)

1. [ ] ▶ Sign in as **Bob** → home → **Business profile**.
2. [ ] ▶ Min price `50000`, max price `10000` → **Save changes**.
   ✅ "The minimum price can't be more than the maximum price."
3. [ ] ▶ Min `10000`, max `100000`, change the description → **Save changes**.
   ✅ "Saved". Leave and reopen the screen: the values are still there.
4. [ ] ▶ Service area → **Pick on Map** → move the pin slightly, radius **25** → confirm → **Save changes**.
   ✅ Saved; shows the GPS badge and "25 km radius".
5. [ ] ▶ Service categories → deselect everything → **Save categories**.
   ✅ Not allowed ("Select at least one"). Select **Catering** again → saved.
6. [ ] ▶ **Weekly availability** → write down which weekday is **12 days from today** → mark that day **unavailable** → **Save availability**.
   ✅ Saved.
7. [ ] ▶ Sign out.

### 7.2 Weekly availability is respected

8. [ ] ▶ Sign in as **Alice** → create **Event 5** `Day Off Test`, date **12 days from today**, venue near you, **Catering** → create → sign out.
9. [ ] ▶ Sign in as **Bob** → Enquiries.
   ✅ **Day Off Test is NOT listed** (Bob doesn't work that day).
10. [ ] ▶ Business profile → set that weekday back to **available** → save → sign out.
11. [ ] ▶ Sign in as **Dave** → Enquiries.
    ✅ **Day Off Test · Catering is listed** (Dave works that day). Don't accept it yet.
12. [ ] ▶ Sign out.

### 7.3 Verification changes take enquiries away

13. [ ] ▶ Sign in as **Admin** → Vendor verification → **Verified** → open **Dave** → **Reject** → confirm.
    ✅ Dave moves to Rejected.
14. [ ] ▶ Sign out → sign in as **Dave** → bell.
    ✅ "Verification unsuccessful".
15. [ ] ▶ Home and **Enquiries**.
    ✅ Red notice "Verification unsuccessful"; Available is empty with **"Enquiries are paused"**; **Day Off Test** moved to **History**.
16. [ ] ▶ Sign out → sign in as **Admin** → Rejected → Dave → **Move back to review** → then (Pending tab) **Verify**.
    ✅ Dave is Verified again.
17. [ ] ▶ Sign out → sign in as **Dave** → bell.
    ✅ "Your business is back in review" and then "Your business is verified".
18. [ ] ▶ Sign out.

### 7.4 Vendor with no map location

19. [ ] ▶ Sign in as **Admin** → Users → create user `Gopal`, email `gopal@test.com`, password `Test@1234`, role **Provider** (business name `Gopal Caterers`) → Vendor verification → verify Gopal → sign out.
20. [ ] ▶ Sign in as **Gopal** → home.
    ✅ Notice **"Pin your business location"**.
21. [ ] ▶ Enquiries.
    ✅ Notice "Pin your business location on the map to start receiving enquiries."
22. [ ] ▶ Tap the notice → Business profile → **Pick on Map** → My location → confirm → **Save changes** → Categories: **Catering** → save.
    ✅ Notices disappear. *(He'll get enquiries for new events near him.)*
23. [ ] ▶ Sign out.

### 7.5 "Accepting new enquiries" switch

24. [ ] ▶ Sign in as **Bob** → Business profile → switch **Accepting new enquiries** OFF → Save changes → sign out.
25. [ ] ▶ Sign in as **Alice** → create **Event 6** `Switch Test`, 15 days ahead, near you, **Catering** → sign out.
26. [ ] ▶ Sign in as **Bob** → Enquiries.
    ✅ **Switch Test is NOT listed**.
27. [ ] ▶ Business profile → switch it back **ON** → save → sign out.

---

## Part 8 — 💻 PC tools for limits and dates (Prisma Studio)

Some rules depend on limits or dates. Prisma Studio lets you change them in seconds.

💻 PC, in a **new** terminal (keep the server running):
```powershell
cd D:\CelebrateHub\server
npx prisma studio
```
✅ A browser tab opens with the database tables.

How to add a setting: open **PlatformSetting** → **Add record** → fill `key`, `value`, `label` (any text) → **Save 1 change**.
How to edit a date: open the table → click the date cell → change it → **Save 1 change**.

---

## Part 9 — Plan limits

### 9.1 Vendor monthly limit (free plan = 5; we'll set it to 1 to test)

1. [ ] 💻 PC: PlatformSetting → add `key` = `FREE_VENDOR_MONTHLY_LEADS`, `value` = `1`, `label` = `test`.
2. [ ] ▶ Sign in as **Bob** → Enquiries.
   ✅ Banner turns red: **"You've used all 1 free enquiries this month. Upgrade for unlimited."** *(Bob already has 1 active booking: Alice's Birthday.)*
3. [ ] ▶ If any enquiry is listed under Available, tap **Accept** → enter a price → confirm.
   ✅ "**Monthly limit reached**" with **See plans** (tap it → opens Plans & billing).
4. [ ] ▶ Sign out → sign in as **Alice** → create **Event 7** `Limit Test`, 16 days ahead, near you, **Catering** → sign out.
5. [ ] ▶ Sign in as **Bob** → Enquiries.
   ✅ **Limit Test is NOT offered to Bob** (he's at his limit).
6. [ ] ▶ Sign out → sign in as **Dave** → Enquiries.
   ✅ **Limit Test** is listed for Dave.
7. [ ] ▶ Sign out.
8. [ ] 💻 PC: delete the `FREE_VENDOR_MONTHLY_LEADS` row.

### 9.2 Customer guest limit (free plan = 50; we'll set it to 3)

9. [ ] 💻 PC: add `FREE_CUSTOMER_GUEST_LIMIT` = `3`.
10. [ ] ▶ Sign in as **Alice** → Alice's Birthday → Guests.
    ✅ Header "1 of 3 guests".
11. [ ] ▶ Add 2 more guests (any names).
    ✅ Both added ("3 of 3 guests").
12. [ ] ▶ Add a 4th guest.
    ✅ "**Guest limit reached** … Join Celebrate Club for unlimited guests" with **See Celebrate Club**.
13. [ ] ▶ Sign out.
14. [ ] 💻 PC: delete the `FREE_CUSTOMER_GUEST_LIMIT` row.

---

## Part 10 — Reviews

1. [ ] 💻 PC: Prisma Studio → **Event** → find **Alice's Birthday** → set `eventDate` to **today** → save.
2. [ ] ▶ Sign in as **Alice** → open **Alice's Birthday** (pull to refresh).
   ✅ Under Bob's card: **Rate this vendor**.
3. [ ] ▶ Rate → 4 stars + comment `Tasty food` → Submit.
   ✅ Review shows on the card (4/5).
4. [ ] ▶ **Edit** → 5 stars → Update.
   ✅ Shows 5/5.
5. [ ] ▶ Change the event status to **Completed**.
   ✅ Bob's card and review are still visible.
6. [ ] ▶ Sign out → sign in as **Bob** → bell.
   ✅ "New Review Received! ⭐". Tap it → opens Business profile.
7. [ ] ▶ Business profile → **Client Reviews & Ratings**.
   ✅ Alice's 5★ review; rating 5.0 (1 review).
8. [ ] ▶ Sign out → sign in as **Alice** → Alice's Birthday → delete the review (🗑) → confirm.
   ✅ Removed; **Rate this vendor** is back.
9. [ ] ▶ Rate again (5 stars) so Bob has a review → sign out.

---

## Part 11 — Admin: users, suspension, deletion

1. [ ] ▶ Sign in as **Admin** → **Users** → Alice → ⋯ menu → **Mark as suspended**.
   ✅ Alice shows **SUSPENDED**. *(If Alice were signed in on another phone, she'd be sent back to the sign-in screen within ~15 minutes.)*
2. [ ] ▶ Sign out → try to sign in as **Alice**.
   ✅ "Your account has been suspended or deactivated".
3. [ ] ▶ Sign in as **Admin** → Users → Alice → ⋯ → **Mark as active**.
   ✅ Alice is ACTIVE again.
4. [ ] ▶ Alice → ⋯ → **Delete** → confirm.
   ✅ "This user has bookings or reviews linked to their account… Suspend the account instead." Alice is **not** deleted.
5. [ ] ▶ **Eve** → ⋯ → **Delete** → confirm.
   ✅ Deleted (she never did anything).
6. [ ] ▶ **Categories** → delete **Catering**.
   ✅ "…has been deactivated instead of permanently deleted". **Switch Catering back ON!**
7. [ ] ▶ Sign out → sign in as **Alice**.
   ✅ Works again.
8. [ ] ▶ Sign out.

---

## Part 12 — Plans, payments & renewals

> Payments need **Razorpay TEST keys** in `server/.env` and the **APK**. Use Razorpay's test details on the payment page (e.g. UPI ID `success@razorpay`). **Never use a real card with test keys.**
> In **Expo Go**, use the 💻 PC shortcut at the end of 12.1 instead of paying.

### 12.1 Customer Carol → Celebrate Club

1. [ ] ▶ Sign up **Carol** (`carol@test.com` / `Test@1234`) → **I'm planning an event**.
2. [ ] ▶ Home → **Celebrate Club**.
   ✅ Plans & billing: current plan **Standard Member** · "Valid · No expiry". Monthly/Annual toggle; plan texts match the benefits (unlimited guests, priority matching, concierge).
3. [ ] **APK only** ▶ **Celebrate Club Monthly** → pay with the test details.
   ✅ Back in the app: "Payment successful"; current plan **Celebrate Club Monthly**, **Valid until** ≈ 30 days from today. Bell: "Subscription Activated! 🎉".
4. [ ] **APK only** ▶ Start a payment and press back / close the payment page.
   ✅ No plan change.
   - *Expo Go shortcut:* 💻 PC → Prisma Studio → **Subscription** → Carol's ACTIVE row → set `planId` to the **Celebrate Club Monthly** plan's id (copy it from **SubscriptionPlan**) and `endDate` to 30 days from today → save. Reopen Plans & billing.
5. [ ] ▶ Read the plan card.
   ✅ "Plans don't renew automatically. We'll remind you a week before it ends." No "Cancel renewal" button.
6. [ ] ▶ **Contact your concierge**.
   ✅ WhatsApp opens to your support number with a ready message *(or "available here soon" if `SUPPORT_WHATSAPP` isn't set)*.
7. [ ] ▶ Tap **Standard Member (free)**.
   ✅ "You're on Celebrate Club Monthly until … You'll move to the free plan automatically after that." Plan unchanged.
8. [ ] ▶ Tap **Celebrate Club Monthly** again.
   ✅ "Already active … You can renew from 7 days before it ends."

### 12.2 Club benefits

9. [ ] ▶ Still as Carol: create an event `Carol's Party`, 18 days ahead, near you, **Catering** → Guests → add 4+ guests.
   ✅ No limit; header shows "N guests total" (not "of 50").
10. [ ] ▶ Sign out → sign in as **Dave** → Enquiries.
    ✅ **Carol's Party** is at the **top** with a **PRIORITY** tag and "Celebrate Club member".
11. [ ] ▶ Sign out.

### 12.3 Renewal reminders and expiry (time travel)

12. [ ] 💻 PC: Prisma Studio → **Subscription** → Carol's ACTIVE paid row → `endDate` = **5 days from now**; clear `reminder7SentAt` → save.
13. [ ] ▶ Sign in as **Carol** → Plans & billing (pull to refresh).
    ✅ "**Ends in 5 days.** Renew now; your remaining days are added on." and a **Renew** button.
14. [ ] **APK only** ▶ **Renew** → pay with test details.
    ✅ "Celebrate Club Monthly has been renewed"; Valid until = old end date **+ 30 days** (no days lost).
15. [ ] 💻 PC: set Carol's `endDate` = **6 days from now**, clear `reminder7SentAt` → **restart the server** (Ctrl+C, `npm run dev`) → wait 1 minute.
16. [ ] ▶ Carol → bell.
    ✅ "**Your Celebrate Club Monthly plan ends soon**". Tap it → opens Plans & billing.
17. [ ] 💻 PC: set `endDate` = **20 hours from now**, clear `reminder1SentAt` → restart server → wait 1 minute.
18. [ ] ▶ Carol → bell.
    ✅ "**… ends tomorrow**".
19. [ ] 💻 PC: set `endDate` = **yesterday** → restart server → wait 1 minute.
20. [ ] ▶ Carol → bell, then Plans & billing.
    ✅ "**… plan has ended**"; current plan **Standard Member** (free).

### 12.4 Vendor Pro (Bob)

21. [ ] ▶ Sign out → sign in as **Bob** → home → **Plan & billing**.
    ✅ Only vendor plans: Starter (free), Growth Pro Monthly, Growth Pro Annual.
22. [ ] **APK only** ▶ Buy **Growth Pro Monthly** with test details. *(Expo Go: use the PC shortcut from step 4 with Bob's row and the Growth Pro Monthly plan id.)*
    ✅ Plan active.
23. [ ] ▶ Enquiries.
    ✅ The "free enquiries used" banner is gone (unlimited).
24. [ ] ▶ Sign out → sign in as **Alice** → Alice's Birthday.
    ✅ Bob's card shows a **PRO** badge.
25. [ ] ▶ Sign out.

### 12.5 Customer → vendor with a paid plan (warning)

26. [ ] 💻 PC: give Carol Club again (step 4 shortcut, endDate 30 days ahead).
27. [ ] ▶ Sign in as **Carol** → Profile → **List your business** → fill both steps (pin location, Catering) → Create.
    ✅ Alert "**Your membership will end** … isn't refundable" with **Keep my customer account** / **Switch anyway**.
28. [ ] ▶ Tap **Keep my customer account**.
    ✅ Nothing changes; Carol is still a customer with Club.
29. [ ] ▶ Sign out.

### 12.6 Admin and plans

30. [ ] ▶ Sign in as **Admin** → open **Celebrate Club / Plans & billing** if visible.
    ✅ "Admin account … not applicable".
31. [ ] ▶ **Plans & pricing** → change Celebrate Club Monthly price to `449` → save → sign out → sign in as **Carol** → Plans & billing.
    ✅ New price ₹449 shown. *(Change it back to 399 afterwards.)*
32. [ ] ▶ Sign out.

---

## Part 13 — Notifications, profile & password

1. [ ] ▶ Sign in as **Alice** → bell.
   ✅ Unread count badge on the bell.
2. [ ] ▶ Filter **Unread** / **All**; long-press a notification → **Mark as read** / **Delete**; **Mark all read**; **Clear read**.
   ✅ All work.
3. [ ] ▶ Profile → edit **name** → save.
   ✅ Updated everywhere.
4. [ ] ▶ Edit **email** to `bob@test.com`.
   ✅ "Email is already in use by another account."
5. [ ] ▶ Edit **mobile number** to a new number → save.
   ✅ Saved.
6. [ ] ▶ Change password with a **wrong** current password.
   ✅ "Current password is incorrect." (you stay signed in)
7. [ ] ▶ Change password correctly to `Test@5678` → sign out → sign in with the new password.
   ✅ Works.

---

## Part 14 — General quality (check while doing everything above)

- [ ] The **keyboard never hides** the field you're typing in: Add guest, Rate & review, Accept enquiry (price), location search, admin notes, profile edits, event details.
- [ ] Android **back button** and the in-app back arrows go back one screen and never sign you out.
- [ ] **Pull down to refresh** works on Home, Events, Enquiries, Notifications, Gift registry, Plans & billing.
- [ ] All text is readable (no light text on light backgrounds); nothing is cut off.
- [ ] No red error screens; no spinners that never stop. Every failed action shows a clear message.
- [ ] **Airplane mode:** turn it on, try to open a screen or save something → friendly error, no crash. Turn it off → app works again and you are **still signed in**.
- [ ] Leave the app in the background for 20+ minutes, come back → it still works without signing in again.

---

## Part 15 — Google sign-in (APK only)

1. [ ] ▶ Sign out → **Continue with Google** → pick a Google account you haven't used here.
   ✅ Signed in → choice screen (new account) → choose **I'm planning an event** → customer home.
2. [ ] ▶ Sign out → Continue with Google with the same account.
   ✅ Straight to the home screen.
3. [ ] ▶ Profile → **Sign-in & security** → set a password (no current password needed) → sign out → sign in with that email + password.
   ✅ Works.

---

## Cleanup after testing

- 💻 PC: make sure the test `PlatformSetting` rows are deleted (Part 9).
- Admin → Categories: **Catering** and any toggled categories are **on**.
- Admin → Plans & pricing: prices back to the original values.
- Before go-live: switch Razorpay to **live** keys, change the admin password, and clear the test data (ask the developer).

---

## Reporting a bug

```
Step:          e.g. Part 7, step 9
Account:       bob@test.com (Vendor)
Build:         APK from <date>  /  Expo Go
Phone:         e.g. Redmi Note 12, Android 14
What I did:    …
Expected:      (copy the ✅ line)
What happened: …
Time:          14:32
Screenshot / screen recording: attached
```

---

## Sign-off

| Part | Area | Pass |
|---|---|---|
| 1–3 | Admin setup, vendor sign-up & verification | ☐ |
| 4 | Customer events, venue map, guests, gift registry | ☐ |
| 5–6 | Enquiries, bookings, cancelling events | ☐ |
| 7 | Vendor profile & matching rules | ☐ |
| 9 | Plan limits | ☐ |
| 10 | Reviews | ☐ |
| 11 | Admin users, suspension, deletion | ☐ |
| 12 | Plans, payments & renewals | ☐ |
| 13 | Notifications, profile & password | ☐ |
| 14 | General quality | ☐ |
| 15 | Google sign-in | ☐ |
