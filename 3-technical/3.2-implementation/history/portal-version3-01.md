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

## Checkpoint 2026-12-25 (ICT): fixes after the first independent review

- Review of `0d0d0df` asked for changes before staging. All listed items are fixed in this checkpoint.
- Look-up rule, replacing the per-syllable score: an item matches only when two adjacent syllables of the person's text (common words not counted, except one sitting between two matching syllables) appear together in its title, its hand-written keywords or its description, with at least two matching syllables. A phrase found only in a title needs a third matching syllable; a phrase found only in a description needs a second phrase. Phrases that occur in more than four items of a collection ("an toàn", "du lịch") count only when they are in the keywords. Sector and area add to the score but never make a match. The same rule applies to text typed with or without accents. A second result must have its phrase in the title or keywords.
- Keywords (`KEYWORDS` in `assistant.js`, not in the shared data files): phrases people use that the briefs do not ("rác thải" for a brief titled "chất thải"), for the 28 province briefs, 8 others and 4 records stories.
- Checked by test: every brief's own title finds that brief; each opening suggestion gives the same result typed without accents; the wrong-topic examples from the review return nothing or only the right brief ("bệnh viện quá tải" now finds the waiting-time brief through a keyword; "thực phẩm bẩn", "an toan thuc pham", "hàng giả", "trẻ em đuối nước", "giao thông kẹt xe giờ tan trường" return nothing).
- Sources: "Design Thinking" is no longer listed as a source; it is shown below the draft as a reading tip. Each source card says what it opens ("Mở bài toán", "Mở Bảng vàng", "Mở Kho tri thức"), because the portal has no address for a single records story or knowledge item. The opening bullet now says that briefs and initiatives the assistant mentions come with a source.
- The illustration notice sits under both the sign-in form and the chat.
- Hand-off: the portal validates the draft first and drops junk; if the account server has not answered it leaves the draft for the next load; if the tab holds another account's state it reloads and keeps the draft; the draft leaves `sessionStorage` only after the idea is created. The save button is disabled on click.
- Also changed: focus returns to the input after "Làm lại"; a suggestion tapped on a touch device does not reopen the keyboard; the log region wraps the list; on phones the sign-in form comes before the demo box and the bullet list is hidden; after sign-in the header shows the name and "Vào không gian làm việc" (wide screens; on phones the chat panel carries that link); "Nộp hồ sơ có sẵn" is a separate line under the draft for people who already have a document; a missing or non-numeric `Retry-After` gives a message without a number.
- The 403 seen in the portal console with the demo account is `GET /api/my-results`, which the server refuses for the demo account (`demo_locked`). It happens on every portal load with that account and is not caused by the hand-off.
- Tests: `node --test`, 241 passed, 0 failed (run 2026-12-25 after the fixes; the 8 tests in `tests/version3.test.js` were extended, none added). `node --check` on the three page scripts and `app.js`.
- Browser (own local server, throwaway database, generated demo account). 375 px: sign-in form and its button inside the first screen (button ends at 643 of 812 px), signed in through the demo box, opening suggestion about waste found its brief, draft, save, idea arrived at step 1 with the brief linked; no sideways scroll. 1440 px: "nghe det tho cam it nguoi tre theo" found the brief and the records story; "thực phẩm bẩn" and "giao thông kẹt xe giờ tan trường" answered that nothing matched, with no source cards, and the second went on to a free-idea draft; "Làm lại" returned focus to the input; "bệnh viện quá tải" to draft, save, arrival in the portal.
- Not run in the browser: return through the back button after saving (the tool has no history for it), a wrong password, the rate-limit message, reduced motion, a real phone, an account other than the demo account.
- Known limits now: a keyword search still cannot find topics worded differently from the briefs and keywords; such text gets the "nothing matched" answer and the free-idea route. "Người lớn tuổi khó dùng dịch vụ trên điện thoại" also lists the phone-scam brief as a second result.
- Review: second pass pending. Deployment: none.

## Checkpoint 2026-12-25 10:39 ICT: staging deployment

- Requested by the owner on 2026-12-25: deploy /version3/ to stg after review.
- Done: PR 91 merged to `main` (merge commit `968c5e9`); `deploy/deploy.sh stg` ran from that commit, reran `node --test` (241 passed, 0 failed), backed up, and did not restart the container (no server change).
- Verification on the live site at 1024 px: script ended with "Xong: 968c5e9579 đang chạy trên stg"; https://stg-1p1ip.prismate.online/version3/ shows the sign-in panel with the demo box and the illustration notice; signing in with the demo account opened the chat in the same panel; the shrimp-pond suggestion returned one cited brief with its source card and follow-up choices.
- Not run on the live site: the rest of the conversation, saving the draft into the portal, phone width.
- The fixes made after the review have had no second independent review.
- Backup: `~/apps/1p1ip/backups/20261225-103920-before-968c5e9579`.
- Next action / owner: owner tries /version3/ and says whether it replaces the home page, and which topics the assistant must handle in a demo.
