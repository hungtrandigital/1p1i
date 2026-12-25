# PORTAL-VERSION3-01: trial page that opens on sign-in and an idea assistant

- Scope: `nghean-innovation-workspace/dist/version3/` (new), `dist/app.js` (hand-off hook), `dist/i18n-en.js`, `tests/version3.test.js`
- Requested outcome (owner, 2026-12-25): keep the look of `/version2/`, drop its four-petal concept, and make the page open on a sign-in panel that leads straight into an assistant people talk to in order to find an idea. For the POC the assistant follows a script; it must show how the later retrieval-based assistant will behave.
- Requirement source: owner's messages and answers in the working session of 2026-12-25.

## Checkpoint 2026-12-25 (ICT)

- Done: `/version3/` served from `dist/version3/`. First screen: headline and one panel. Signed out, the panel is the sign-in form (demo account box with a fill button when the server offers one, links to register and password reset). Signed in, the same panel is the chat. The page asks `GET /api/me` on load and signs in with `POST /api/login`, the same calls the portal uses.
- Assistant (`assistant.js`): four scripted turns (concern, who is affected, approach, draft). Each turn shows the look-up steps and numbered sources. Sources come from a keyword search over the page's own sample data: the 80 open briefs, the 12 records stories, and the 8 knowledge items. Nothing is cited unless the search found it; when nothing matches the assistant says so. Suggested answers on turns two and three are taken from the matched brief's own fields. The draft repeats the person's words.
- The provider sits behind `reply(conversation) → Promise<{text, steps, sources, choices, draft?}>`, so a real model with retrieval can replace the script without touching the page code.
- Hand-off: "Lưu thành bản nháp và soạn tiếp" writes the draft to `sessionStorage` and opens the portal at step 1. The portal (`takeHandoff` in `app.js`) reads it once after the account is known, keeps four text fields with length limits and a brief id only if it exists, and creates the idea through the same function as the new-idea dialog.
- Below the first screen: what the assistant does, the four steps with links into the portal, the five landscapes and the records cards carried over from `/version2/`, the "Nộp hồ sơ có sẵn" entry, and a closing invitation.
- Removed against `/version2/`: the petal logo scene, the "Tấm vải của bạn" counter, the "add your idea" scene, the red thread and the four-part closing picture. The opening now has a woven band along its lower edge.
- Not done: no AI model is connected; the page says so beside the chat. The conversation is not stored: a reload starts it again. English text for the page. `/version3/` is not linked from the home page.
- Known limits: the knowledge list is repeated in `assistant.js` (a test checks it against `app.js`). The keyword search can return a loosely related second brief for text typed without Vietnamese accents. The demo account's saved draft stays on the device, as elsewhere on the portal.
- Hand-off risk: if the browser tab still holds another account's unsaved state when the portal opens, the portal reloads to separate the two accounts and the draft, already taken out of `sessionStorage`, is lost. Not reproduced; noted for review.
- Branch: `ui/version3`, not pushed.
- Tests: `node --test` in `nghean-innovation-workspace/`, 241 passed, 0 failed (run 2026-12-25; 8 of them new in `tests/version3.test.js`). `node --check` on the three new scripts and `app.js`.
- Browser (local server, throwaway database, generated demo account): at 1440 px signed in through the demo box, ran the conversation to the draft with markup typed into an answer (shown as text), saved, and saw the idea open at step 1 of the portal with the brief linked; reloaded `/version3/` and landed in the chat; viewed each section; flipped a records card. At 375 px ran one turn of the chat and checked that nothing scrolls sideways. Not run in the browser: a wrong password, the rate-limit message, a server without a demo account, reduced motion, keyboard-only use, a real phone.
- Review: none yet.
- Deployment: none.
