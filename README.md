# Skunkworks Academy Events

The Academy’s event discovery site at **https://events.skunkworksacademy.com/**.

The site is static HTML, CSS and progressive JavaScript enhancement. A small Node build generates the catalogue, individual event pages, metadata and calendar files from one reviewed event dataset. It does not collect registration data or introduce a separate identity system.

## Visitor features

- Search by event name, organiser or topic; filter by availability and topic.
- Bookmark a filter using the page URL, with clear empty states and reset controls.
- Open an individual event page directly, including with JavaScript disabled.
- Follow verified organiser links for viewing or registration.
- Copy a prepared caption, open it in WhatsApp, or download approved PNG/SVG artwork.
- Download an iCalendar file for a scheduled event with verified start/end times. On-demand sessions do not generate a calendar entry.
- Use the canonical Academy header, drawer, theme and footer. A preserved fallback remains available if the shared loader fails.

The initial published record is **Commvault SHIFT 2026**, verified as on-demand on 3 December 2026 at https://www.commvault.com/shift.

## Development and validation

Requires Node 24 or later. Runtime pages have no package dependencies; Playwright and axe-core are pinned development dependencies.

```sh
npm ci --ignore-scripts
npm run build
npm run check
npx playwright install --with-deps chromium
npm run test:browser
npm run serve
```

The preview binds to `127.0.0.1:4199`. It serves only allowlisted public files and exact canonical shell fixtures; it rejects writes and source-file requests. Set `PORT` to change the port. If an approved installed Chromium is available, `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` can select it. A missing browser or invalid font rendering fails the browser gate; it is not a successful test.

`npm run check` verifies that generated files match source data and then runs source, date/calendar and preview-isolation tests. Browser evidence is written to `test-results/` and retained by the existing Events quality GitHub Action. Canonical shell fixtures execute the actual shared scripts, with Google Fonts CSS stubbed to empty for deterministic system-font checks. That fixture mode is not a live production network test.

## Updating events

Edit `data/events.json`, set its `reviewedAt` date and explicit UTC `asOf` content timestamp, run `npm run build`, and commit both source and generated output. Do not hand-edit `index.html`, `events/*/index.html`, `sitemap.xml`, `robots.txt` or `generated-files.json`.

Each record needs a unique lowercase slug, title, description, organiser, type, format, status, HTTPS organiser/source links, verification date, deterministic UTC update timestamp and topics. Optional fields include a tagline, audience, track descriptions and approved artwork basename plus alt text under 100 characters.

| Status | Meaning | Date fields |
| --- | --- | --- |
| `on-demand` | Sessions are available to watch at the organiser’s destination. | Omit live dates. |
| `scheduled` | A dated live event with verified registration details. | `startsAt`, `endsAt` with seconds and explicit timezone; `location` for a physical event. |
| `archived` | A past event retained for discovery. | Omit live booking dates. |

The build rejects duplicate IDs, unsafe links, invalid dates and misleading on-demand dates. Generated status is deterministic at the catalogue’s explicit `asOf` timestamp. Scheduled events become archived after their end time when the page is enhanced; advancing `asOf` and rebuilding removes expired calendar links/files. Refresh this reviewed snapshot after a dated event ends so the no-JavaScript page also reflects its archive status. Update the record promptly when an organiser cancels, reschedules, removes recordings or changes registration. Do not treat the presence of a source URL as proof that a future update has been verified.

Generated files are tracked in `generated-files.json`. Removing a record removes only that record’s generated HTML/calendar on the next build. The script does not recursively delete unrelated paths.

## Brand and shared shell

Follow https://brand.skunkworks.africa/. `tokens.css` is the official semantic-token snapshot; `events.css` maps the current Group palette through scoped page variables so the shared Academy theme cannot change local spacing roles.

Production loads the canonical Academy runtime from its official origin. It supplies a single header/drawer and footer. Do not copy a second global navigation bar into event content. The ordinary portal link is retained; property-session and return-context opt-in metas are deliberately absent. No Microsoft tenant, application registration, permissions or identity settings are changed here.

See [brand provenance and shell fixtures](docs/brand-sources.md) for exact upstream sources, hashes, integration conventions and the fixture update procedure.

The Commvault sharing artwork is the completed Skunkworks campaign artwork from this project. Its embedded mark is the approved official logo. Content is provided by Commvault and shared by Skunkworks; the artwork does not imply that Skunkworks owns or hosts the sessions.

## Publication

The existing repository uses GitHub Pages from the main branch with the existing `CNAME`. This change preserves that deployment model. `_config.yml` excludes development code, fixtures, source data and documentation from Jekyll publication. GitHub Actions validates the generated pages before a reviewed change is merged.

Do not interpret a repository commit, an internal preview or a successful Pages job as evidence that the public domain is reachable. After release, check the homepage, direct event route, scripts/styles, downloadable PNG/SVG and canonical shell at the public URL, and record the exact deployed commit.

## Integration boundaries

The current release handles event discovery and links to verified organisers. Teams webinar creation, Graph/Outlook scheduling, Dynamics/Dataverse registration tracking, partner approvals and personalised recommendations need separately configured Microsoft tenant endpoints, permissions, data ownership and retention rules. They are not simulated in the UI. Calendar files are downloads, not invitations or writes to a user’s calendar.
