# EventSphere campus events

[EventSphere](https://eventsphere-campus.pages.dev/) runs on Cloudflare Pages and the existing D1 database. This package contains source, tests, installation SQL and a built Pages ZIP. No production accounts, registration details, QR passes or credentials are included. The deployable package is [EventSphere-Pages.zip](EventSphere-Pages.zip) at the repository root.

## Website update for the live campus site

The Cobalt Blue and Bootstrap update **requires no database migration**. Keep the existing **DB** binding on the **eventsphere-campus** Cloudflare Pages project. For a direct upload, select **Create deployment → Production** and upload **EventSphere-Pages.zip** from this repository. Verify the homepage and a category link after publishing. Keep the preceding Pages deployment for rollback. Existing registrations, QR passes, attendance records and user accounts stay in D1. Skip the installation SQL on the live project.

## Frontend design

- [Cobalt Blue](frontend/src/cobalt.css) supplies the screen colours. The entry pass keeps its high-contrast print styles.
- [Bootstrap 5.3.8](frontend/src/bootstrap.scss) is compiled locally with Sass. The site uses form controls, responsive tables, accessible labels and layout utilities. React handles navigation and interactions.
- [Discover](frontend/src/pages/Discover.jsx) and [Samples](frontend/src/pages/Samples.jsx) use unordered lists for categories and event cards, ordered lists for the featured slides and registration steps, and description lists for event details. [Registration](frontend/src/pages/Registration.jsx) uses a description list for pass details. List markers are hidden to keep the original layout.

## Finding campus events

- [Home](https://eventsphere-campus.pages.dev/) combines the featured carousel with the searchable event list. Tap a heart to save an event on this browser. A bookmark does not reserve a seat.
- Browse **Seminars**, **Conferences**, **Hackathons**, **Workshops** or **More**. On a phone, swipe the category bar or open the menu. Search within a category or return to Home for a campus-wide search. Use a month to limit the results to scheduled events.
- Open an event and choose **Register for Event**. For example, [CodeStorm – 24 Hour Hackathon](https://eventsphere-campus.pages.dev/event/codestorm-24-hour-hackathon) uses the same [registration form](https://eventsphere-campus.pages.dev/register/codestorm-24-hour-hackathon), QR passes and check-in workflow as the other events. Each email can register once per event. The 19 events without a confirmed date display **Date to be announced**. Their existing capacity is 100 each. Registration remains available while places last.
- Previous **/events** links lead to Home. Existing links to the 21 retired listings show a closure notice and a route to **My passes**. The former Technology and Other events pages lead back to Home. Use **Copy event link** or **Download poster** to share a listing. All 22 event details now offer an 880 × 1100 JPEG poster. The 19 undated events use 480 × 600 WebP thumbnails. The scheduled events have separate photographs for the landscape cards and featured carousel.
- In [Staff](https://eventsphere-campus.pages.dev/staff), select **Create event**, choose a category and venue, set the event date and registration deadline, then save a draft or publish. Published events appear in their category and on Home. Tech Innovation Summit appears in Conferences. Its old ID and registration link are unchanged.
- The three original venue assignments are **Outdoor Ground** for Tech Innovation Summit, **Indoor Auditorium 1** for Creative Design Workshop and **Indoor Auditorium 2** for Startup Connect 2027. Confirm these allocations with the college before advertising them. New events use these same venue choices.

## Implementation and preservation

The posters, header and footer use Logo 02 (Admit). All photos are self-hosted and illustrate the activities. They do not show the actual campus events. See [photo credits](frontend/public/photo-credits.txt) for photographer names and links. All seven categories have their own banner image.

A scheduled poster is shown only while its title, venue and date match the printed information. If a scheduled event changes, update its JPEG and print metadata in **frontend/src/pages/Discover.jsx**. The website falls back to a landscape photo when the printed details no longer match.

The Worker returns 22 active public listings for the original campus installation. The 13 replacements have fresh IDs between **-301** and **-316**, with gaps. The six retained undated events and three dated events retain their IDs. All four Business events are retained. No data migration is needed.

The 21 retired events are hidden from discovery and closed to new registrations. When an event has registrations, staff can still select its **Archived** entry to verify original passes, run check-in and export that roster. Public and admin event counts exclude the archive. Historical registrations and check-ins remain in staff totals. Passes stay with the event a student registered for. Register separately for a new event.

**frontend/src/venues.js** translates legacy city labels when displaying existing events and passes. **frontend/src/samples.js** assigns the poster events to campus venues. Old device copies, printed QR codes and account links keep their registration IDs. A previously printed PDF retains its original wording. Open **My passes** to see the current venue or print an updated copy.

Keep all existing numeric IDs, including archived IDs, slugs, saved IDs, database markers and zero timestamps of the undated events stable. The existing **?samples=1** compatibility flag requests the full list. The first successful registration for each active undated event creates the event row, registration and pass in a single transaction. Browsing does not insert rows. Each event keeps its own registration limit, duplicate-email checks, check-in history and CSV export. Scheduled events retain their positive IDs, dates and deadlines.

The **Events** tab identifies older events with registrations as archived. Prior registrations and attendance from rehearsals remain in those totals. Check them before preparing an official report. Keep the D1 database and all subsequent registrations intact if rolling back the website.

## Start as the site owner (first setup only)

1. Open the **Console** for the production D1 database named **eventsphere-registrations**. Privately execute the following read-only query once. Never send the result in a message.

```sql
SELECT owner_code FROM es_account_settings WHERE id=1;
```

2. Open [Set up administrator](https://eventsphere-campus.pages.dev/admin). Paste the result, choose a name and an unused username, and set a unique password of at least 15 characters. Save it in a password manager. The code is consumed on success. A null result means setup has already been used. Sign in with your personal account.
3. Choose **Users → Invite user**. Select the person's role, confirm their identity and share the copied invitation privately with them. It includes a link to [Accept invitation](https://eventsphere-campus.pages.dev/account?mode=accept), a username and a code that expires in 24 hours. No email is sent. Each person sets their own password. A person already signed into an individual account should sign out before accepting another invitation.
4. **Users → Manage** changes a role or disables an account. Saving changes invalidates all earlier sessions for that account. A password reset issues a new invitation and ends previous access. Confirm identity before granting roles or replacing logins. Names and usernames are self-declared.
5. **Events** shows scheduled events, events awaiting dates and drafts with capacity, registrations and check-ins. Open an event for the roster, printable passes, CSV export or check-in. Refresh to retrieve latest totals.
6. **Access** shows whether the old staff keys are still accepted. Leave them on during transition. Once each staff member has tested their personal login, the administrator can permanently retire both keys and their sessions together. Disabling one account does not prevent a person who knows a still-active shared key from using that key.

## Who can do what

| Role | Access |
| --- | --- |
| Guest | Browse and register, print the QR pass and optionally save a copy on that device. |
| Participant | Sign up at [Create account](https://eventsphere-campus.pages.dev/account?mode=join). Keep passes across devices and change the password. No access to staff tools. |
| Volunteer | Verify a pass for a published event by camera or registration ID and confirm attendance once. No roster, email, event creation or CSV access. |
| Organiser | Manage all events, draft and publish, see totals and rosters, export CSV, reprint passes and check people in. |
| System administrator | One site owner with access to the user directory, invitations, roles, access settings and all organiser tools. When using check-in, the original attendance table records the organiser role. |

Use [Sign in](https://eventsphere-campus.pages.dev/account) for personal accounts. The [staff page](https://eventsphere-campus.pages.dev/staff) also accepts existing shared keys until retired. Usernames are case-insensitive. Passwords are case-sensitive. Sessions last eight hours. On a shared device, sign out and avoid saving a local copy of a pass. Sign-in replaces the current account in that browser.

## Passes and check-in

Participants may continue as guests. There is no need to register again. To link a previous pass, sign in and choose [My passes → Link existing pass](https://eventsphere-campus.pages.dev/passes). Supply the original registration email and the 16-character ID printed below the QR. Only one account can link each pass. Email alone cannot retrieve a pass. For a lost pass the organiser should verify identity before reprinting. A linked pass keeps its original QR and attendance record. A device copy remains in that browser until removed independently.

Use the local test database for rehearsals. At the event, display the pass on a second screen. On an HTTPS phone, sign in as a volunteer, select the matching event, allow the camera and scan. Compare the name with an ID card. Verification alone leaves attendance unchanged. Choose **Confirm check-in** once. Repeating it should show **Already checked in**. Refresh the organiser dashboard and check for one entry marked Present in the CSV. Never mark a real participant present just to test.

## Earlier accounts migration and recovery

These historical instructions apply only to older installations that have migration **001** and still need **002**. Skip this section on the working campus site. Paths below start in **frontend**.

1. Verify the active production Pages project and its **DB** binding. Record the working deployment before changing it. Confirm the existing registration, pass and attendance counts. Retain a private backup. **safeguards/accounts-snapshot.sql** creates a one-time, in-database copy of the original registration rows with their QR codes and attendance. It cannot protect against loss of the entire database. Keep an independent private export where possible. Never include real data in this project.
2. Run **safeguards/accounts-compare.sql**. Require zero changed registrations, passes, attendance and missing passes. Run **migrations/002-accounts.sql** on that same database. It adds account settings, users, sessions, pass links and indexes. It does not replace the original tables. Repeat the comparison. The test fixture belongs only in a disposable database.
3. Upload **EventSphere-Pages.zip** to the existing Pages production environment. Keep **DB** unchanged. Verify the public listing, staff, account, admin setup and passes screens. Compare again. New signups may increase totals.
4. If necessary roll the site back to the last working Pages deployment, leaving D1 intact. Do not restore a stale database over later registrations. Old deployments cannot use personal accounts. A rollback does not reactivate retired keys.
5. For a fresh test database use **tests/fixture.sql**, then migrations **001** and **002** in order. Production already has the original events. Do not repeat these installation steps on a working site.

**Administrator password recovery only.** If the administrator loses their password, the database owner can permit one recovery by running the statement below privately. Then use the setup query at the top, visit **/admin** from a signed-out browser and enter the **existing administrator username** with a new password. This keeps the same account ID, invalidates previous sessions on success and consumes the recovery code. No other staff member can perform this through the dashboard.

```sql
UPDATE es_account_settings SET owner_code=hex(randomblob(24)) WHERE id=1 AND owner_code IS NULL AND EXISTS(SELECT 1 FROM es_users WHERE role='admin');
```

## Development and tests

Use Node.js 24. Inside **frontend** run the commands below. Local preview uses a separate SQLite database and shows its own private setup codes in your terminal.

```sh
npm ci
npx playwright install chromium
npm run lint
npm test
npm run preview
```

The build packages **cloud/worker.js** and the shared event catalogue and venues into a single **dist/_worker.js** for Pages. Run **npm test** to rebuild before the API tests. **server.mjs** is for local development only. The included D1 emulator and browser tests use fictional records. They exercise migration replay, exact comparisons, role restrictions, invitation expiry, session changes, owner recovery, capacity, duplicate registration, deadlines, QR scanning with simulated camera input, duplicate check-ins, CSV and cross-device pass access.

The discovery tests cover navigation, filtered links, saved events, category removal, publishing categories and responsive layouts from 320 to 1440 pixels. The read-only gallery test checks all 19 undated detail pages, all 38 associated poster files, a download, mobile navigation, filtering and saved events. It compares a fixture registration, pass, attendance, local pass and all event records before and after the test, and fails on any non-GET request. A second browser test registers for CodeStorm – 24 Hour Hackathon, prints and reloads the pass, scans it with a simulated phone camera, confirms attendance once and verifies the event roster and CSV. The D1 tests issue passes for all 19 undated events, race duplicate signups, final seats and check-ins, reject wrong-event passes and compare original registrations, passes, attendance and event totals before and after testing.

The browser uses Web Crypto PBKDF2-SHA-256 with a random 16-byte salt and 600,000 iterations. The server derives a separate verifier from the submitted credential. Treat the credential as password-equivalent and never log request bodies. Use HTTPS. Session cookies are Secure, HttpOnly and SameSite Strict. Usernames and display names do not establish real identity. Protect owner access to D1 and issue staff roles only after independent verification.
