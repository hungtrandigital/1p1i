# PORTAL-DIRECT-SUBMIT-01: one-screen submission of a ready dossier (illustration)

- Scope: `nghean-innovation-workspace/dist/app.js`, `account.js`, `i18n-en.js`, `website.css`, `admin-core.js`, `admin.js`, `server/experts.js`, `server/EXPERT-API.md`, `tests/direct-submit.test.js`, `tests/admin-core.test.js`, `tests/experts.test.js`
- Requested outcome: a person who already has a document can submit it on one screen without the four steps. The owner limited this to an illustration for the POC on 2026-12-24: no upload, no file storage.
- Requirement source: owner's requests in the working session of 2026-12-24.

## Checkpoint 2026-12-24 (ICT)

- Done: portal route `#submit` ("Nộp hồ sơ có sẵn") with title, 1 to 5 listed files, optional related brief and links; entry buttons on the home page, the workspace screens, the new-idea dialog and the records page; the same attached-files block on step 4. Only the name and size of each picked file are recorded (`idea.files`, copied to `submission.data.files`); file contents are never read, stored or sent, and the screen says so.
- Sending rule: a title, plus either at least one listed file or the four fields required before. Account and demo-account rules unchanged.
- Staff page: `pickData` keeps a cleaned file list; a version with a listed file needs only a title (`requiredFor`); the dossier view lists names and sizes and states that nothing is stored. Assigned experts receive the same cleaned list from `server/experts.js`.
- Not done: real upload, storage, download, virus scanning. A first design with a server upload endpoint was stopped before any code was written, on the owner's instruction.
- Known limits: the unsent form lives in page memory, so a reload or a language switch clears it; two devices editing the same dossier at once can show a stale file list on step 4.
- Branch: `ui/quick-submit`.
- Tests: `node --test` in `nghean-innovation-workspace/`, 232 passed, 0 failed (run 2026-12-24 after both reviews' fixes).
- Browser (local server, throwaway database, 1280 px): form, refusal of a disallowed type, escaped file names, sign-in round trip keeping the form, send, records page, and the staff dossier view. 375 px layout checked by the implementing agent. Not run: sign-out clearing the form (covered by a test against the real account script), expert view of a files-only dossier (covered by a server test).
- Review: independent read-only review, one must-fix (unsent form survived sign-out in the same tab) and eight minor findings. Fixed: the must-fix, placeholder wording, file-list cleaning, XP figure in the notice, message when the account server is down, stale test text, English plurals. Not fixed: the two known limits above.
- Second independent review (after the fixes): no security, data-loss or exposure defect. One more path fixed: switching straight to another account through a password-reset link now clears the unsent form. Accepted as is: signing out of the demo account also clears the unsent form.
- Deployment: see the next checkpoint.

## Checkpoint 2026-12-24 16:46 ICT: staging deployment

- Requested by the owner on 2026-12-24: deploy to stg-1p1ip.prismate.online after review.
- Done: PR 87 merged to `main` (merge commit `e663de6`); `deploy/deploy.sh stg` ran from that commit. The script reran `node --test` (232 passed, 0 failed), checked the server start with the current `.env`, backed up, restarted the container because `server/` and `compose.yaml` changed, and compared the live files.
- Also delivered to stg by this deployment, already on `main` since `4d95fe4`: http requests are redirected to https and a one-day `Strict-Transport-Security` header is sent. The owner was told before the deployment.
- Verification: script ended with "Xong: e663de6c93 đang chạy trên stg"; `DEPLOYED` on the server names `e663de6`; container healthy; `#submit` opened on the live site and shows the form with the illustration notice; `admin.html` still redirects a signed-out visitor to sign-in; the server's `dist/admin*.js` contain `assignSteps`.
- Not run on the live site: sending a dossier, and the staff page behind sign-in (no sign-in was made on stg in this task).
- Backup: `~/apps/1p1ip/backups/20261224-164627-before-e663de6c93`.
- dev (dev-1p1i.prismate.online) was not deployed in this task and still runs `4d95fe4`.
- Next action / owner: owner tries the form and the staff page on stg with the partner; decides whether real upload is built in the new backend.

## Checkpoint 2026-12-24 (ICT): layout of the page and demo sign-in on the portal

- Owner feedback after trying stg: the `#submit` page sat too far left, and the portal sign-in form should offer the demo account with a fill button, as the staff sign-in form does.
- Done:
  - `#submit` uses the workspace's two-column layout (`work-layout`): the form on the left; on the right "Sau khi gửi" (what happens next) and the link to the four-step route. The 820 px cap on the form is removed.
  - The demo account box shows on every sign-in form when `GET /api/demo-login` returns an account. On the portal form it adds: the demo account is view-only, register to send. Where the staff page has its own address the server returns nothing to the portal, so nothing shows there.
- Not changed: the demo account still cannot send a dossier or save drafts to the server. Presenting the send needs a registered account.
- Files: `dist/app.js`, `dist/account.js`, `dist/website.css`, `dist/campaign.css`, `dist/i18n-en.js`, `tests/direct-submit.test.js`. No server file.
- Tests: `node --test`, 233 passed, 0 failed.
- Browser (local server, throwaway database and generated demo account): `#submit` at 1920, 1280 and 375 px, no sideways scroll, one column on the phone width; `#login` shows the box, the button fills both fields, the note is present; `#login/admin` shows the box without the note.
- Review: no separate review for this interface-only change.
- Deployment: see the next checkpoint.

## Checkpoint 2026-12-24 16:53 ICT: staging deployment of the layout and demo sign-in

- Requested by the owner on 2026-12-24 as feedback on the staging pages.
- Done: PR 89 merged to `main` (merge commit `510fb61`); `deploy/deploy.sh stg` ran from that commit, reran `node --test` (233 passed, 0 failed), backed up, and did not restart the container (no server change).
- Verification on the live site: script ended with "Xong: 510fb610ff đang chạy trên stg"; `#submit` at 1920 px shows the two columns filling the page width and at 1024 px one column without sideways scroll; `#login` shows the demo account box with the note, and the button fills both fields.
- Not run on the live site: signing in with the demo account, and sending a dossier.
- Backup: `~/apps/1p1ip/backups/20261224-165351-before-510fb610ff`.
- Open question for the owner: whether the demo account should be able to show the send step. Today it is view-only on the portal.
