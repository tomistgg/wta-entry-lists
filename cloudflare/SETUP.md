# Shared WTA endpoint for Haute Cadence and WTA Tracker

This Worker relays live WTA calendar, match, ranking, player-identity, and entry-list requests.
It returns upstream responses without saving them to repository files. It does not trigger GitHub Actions.
Both websites can keep their current GitHub Pages addresses.

WTA Tracker's Refresh button also saves complete entry-list snapshots in Cloudflare D1. Follow
[D1_SETUP.md](D1_SETUP.md) for its database, binding, background schedule, and publication steps.

The current public Worker base URL is `https://tennis-wta-api.schiter-tomas.workers.dev`.
Use this assigned address for checks, rather than copying a placeholder subdomain from an example.

## Deploy from the Cloudflare dashboard

1. Create a Cloudflare account and use Workers Free. A custom domain is not required.
2. In the dashboard, open **Workers & Pages**, choose **Create application**, then
   **Create Worker** or the **Hello World** template, depending on the dashboard layout.
3. Name the Worker `tennis-wta-api` and deploy the initial example. If asked for a
   Workers subdomain, choose one; it is the middle part of your `workers.dev` address.
4. Open the Worker's code editor (**Edit code**). Replace the example with the entire contents
   of `cloudflare/worker/worker.mjs` from the [WTARG repository](https://github.com/tomistgg/tenis-fem-arg/tree/main/cloudflare/worker).
5. The `ALLOWED_ORIGIN` constant is `https://tomistgg.github.io`. This covers both websites
   when they use that GitHub Pages hostname. Website paths are not part of an origin.
   If the websites use a different hostname, this value must be adjusted before integration.
6. Click **Deploy**. Copy the Worker's production address from its overview/settings,
   for example `https://tennis-wta-api.your-subdomain.workers.dev`.
7. Visit that address plus `/health`. The response should be `{"ok":true}`.
8. Visit that address plus `/api/tennis/tournaments/1110/2026/matches?states=C`.
   A working WTA connection returns JSON containing a `matches` array. This example is a
   known tournament edition, not the dynamically selected list of current events.
   A 502 response means the Worker was reached but WTA returned an error or could not be reached.
9. Supply the public Worker base URL for the website integration. No password, API token,
   GitHub token, custom domain, or additional storage binding is needed for this relay.

For updates, follow [the shared Worker deployment guide](DEPLOY.md).
Cloudflare supports `redirect: "manual"` here; `redirect: "error"` throws before contacting WTA.
If the relay reports a connection failure after updating, inspect the Worker's logs for
`WTA relay fetch failed:` and the underlying error. An upstream redirect is reported as a
502 with `upstream_status` set to the 3xx status; it is not followed automatically.

## Website integration

Both website clients are configured for the public Worker address above. Deploying the Worker alone
does not publish website changes: their updated source files must also be published through GitHub Pages.

Haute Cadence's `wta-live.mjs` discovers current events through `/api/tennis/tournaments/`, fetches their
`/api/tennis/tournaments/{id}/{year}/matches?states=C` responses, and transforms the completed
singles matches in browser memory using the existing last-24-hours rules. It also collects current
singles brackets for Draw refreshes. Its existing player
names, rankings, and calendar labels can still use the WTARG files. Failures should leave the
currently displayed results in place and show an error.

WTA Tracker loads saved snapshots from `GET /entry-lists`. Its Refresh button advances
`POST /entry-lists/refresh`; the Worker discovers upcoming events, parses only main-draw and qualifying
singles entries, attaches deadline-week rankings, and saves a complete snapshot in D1. Player identities
use ranking IDs and the singles entry cards. The browser renders the saved models with `entry-lists.mjs`.
The two-minute cooldown is shared database state across visitors. Setup requires the `ENTRY_LISTS_DB`
D1 binding and tables described in [D1_SETUP.md](D1_SETUP.md).

Tracker saves detected Main Draw and Qualifying additions/removals with each complete D1 snapshot.
D1 retains only displayed tournament editions and their Changes, including any imported current-edition
records from the retired scraper. Data is deleted when a tournament leaves the displayed window.
The website reads all current data and Changes from D1; data updates do not create GitHub commits.

After integration, publish the website changes and verify Refresh from both live website origins.
A direct visit to the Worker tests connectivity, but does not by itself test browser CORS.
Also verify failure behavior and the Tracker cooldown. Tracker keeps previously displayed lists
when a later request fails and shows a clear unavailable state if its initial D1 load fails.

## Local checks of the relay code

Run `node --test cloudflare/worker.test.mjs` from the WTA Tracker directory.
These checks mock WTA responses; a deployed Worker still needs the live connectivity checks above.

## Haute Cadence player photos from Google Drive

The same Worker also serves a photo index at `/photos` and images at `/photos/{file-id}`.
Only JPG, PNG and WebP files directly inside the configured folder are exposed (maximum 10 MiB each).
Subfolders, shortcuts and other documents are excluded. Every included portrait is publicly readable
through the Worker, even when the Drive folder itself is private.

1. Enable the Google Drive API in the service account's Google Cloud project.
2. Share the photo folder with the service account's email as **Viewer**. Set General access to
   **Restricted**; visitors do not need Drive access, and should not have Editor access.
3. In the Worker's **Settings → Variables and Secrets**, add:
   - **Secret** `GOOGLE_SERVICE_ACCOUNT_JSON`: the complete service-account JSON file.
   - **Text** `PLAYER_PHOTOS_FOLDER_ID`: `1VeZGNDHrzuMFwMx6hFI9qPmamGJG0tOF` for the current collection.
4. Save/deploy the settings, then replace the deployed code with the complete updated `worker.mjs`
   and click **Deploy**. Credentials belong only in the secret settings, never in this source file,
   the browser, GitHub, or chat. If a key is exposed, revoke it in Google Cloud and replace the secret.
5. Open `https://tennis-wta-api.schiter-tomas.workers.dev/photos`. Expect a JSON object containing
   a `photos` array. A 503 means missing settings. A 502 means Google authentication, Drive API,
   or folder access needs checking. `/health` alone does not test Drive access.
6. Open one returned `path` on the same Worker host to check the actual image.
7. Publish the reviewed Haute Cadence website changes separately to enable automatic portraits.

Use WTA IDs such as `330332.png` for the most reliable matching. Full player names also work, e.g.
`leylah_fernandez.png`, `Leylah Fernandez.jpg`, or `leylah-fernandez.webp`. Matching ignores case,
accents and punctuation and checks the shared player aliases. An ID filename takes priority over a
name filename; for duplicate matching filenames the most recently modified file wins.
Manual uploads take priority over Drive photos. Missing/unavailable photos use the bundled portrait
when available, otherwise initials. Tour Result's separate match-background upload is unchanged.

The Worker caches folder metadata and image bytes for five minutes. Website tabs check the index on
load, on focus when stale, and every five minutes. Allow up to ten minutes for folder changes in an
already open tab; reloading after the Worker's five-minute cache expires picks them up sooner.
Photo versions come from Drive's modification time, so replacements do not reuse old image bytes.
No extra storage binding, Google login for visitors, or repository photo downloads are needed.

Run `node --test cloudflare/worker.test.mjs cloudflare/photos.test.mjs` for the WTA and photo relay checks.
These use generated test keys and mocked Google responses; real Drive access requires the deployed check above.

Photo API references:

- https://developers.google.com/identity/protocols/oauth2/service-account
- https://developers.google.com/workspace/drive/api/reference/rest/v3/files/list
- https://developers.cloudflare.com/workers/configuration/secrets/

Official references:

- https://developers.cloudflare.com/learning-paths/workers/get-started/first-worker/
- https://developers.cloudflare.com/workers/examples/cors-header-proxy/
- https://developers.cloudflare.com/workers/platform/limits/
