# Brand sources and canonical Academy shell fixtures

Verified on **3 December 2026**. These sources support the Events implementation; they do not certify WCAG conformance or prove the current public deployment is reachable from every network.

## Official design sources

- [Skunkworks Design System](https://brand.skunkworks.africa/)
- [Identity](https://brand.skunkworks.africa/identity/)
- [Colour and paired themes](https://brand.skunkworks.africa/colour/)
- [Approved logo library](https://brand.skunkworks.africa/logos/)
- [Typography](https://brand.skunkworks.africa/typography/)
- [Grid and spacing](https://brand.skunkworks.africa/layout/)
- [Accessibility](https://brand.skunkworks.africa/accessibility/)
- [Navigation, including the Academy shell contract](https://brand.skunkworks.africa/navigation/)
- [Current semantic tokens](https://brand.skunkworks.africa/tokens.css)

The current Group palette is Ink Navy `#03033A`, Skunk Blue `#1E6BD0`, Signal Orange `#F24208`, White `#FFFFFF`, Off White `#F7F9FC`, Graphite `#15171A`, Steel Gray `#D8DEE8` and Slate Text `#5A6472`. Pair white text with navy/blue and graphite text with orange. Use underlined blue links on light surfaces. Keep orange accents restrained.

Use approved black/inverse marks, preserve proportions and leave clear space of at least one quarter of the rendered mark height. Navigation marks have a minimum 32px rendered height. The original asset is retained: no recolouring, filtering, stretching or tracing. Use empty alternative text for a mark beside visible identifying text.

The design guidance prefers Inter when an approved self-hosted copy is available, otherwise the supplied system sans stack. Use one meaningful H1, sequential headings, comfortable body line heights, a 4px spacing foundation, and reflow at 320px. Automated browser checks cover only part of the accessibility acceptance requirements.

## Production integration contract

Production loads the canonical remote compatibility include:

```html
<script
  defer
  src="https://skunkworksacademy.com/assets/academy-navigation.js?v=2026.09.08.3&rev=2026.09.08.3"
  data-skunkworks-global-nav="v10"
></script>
```

The compatibility include loads the actual v11 navigation, page-contract runtime and canonical theme. The v11 runtime then installs the shared UI and footer. One global header and one hamburger drawer are used at every viewport; do not add another horizontal row of global destinations. The shell reserves 72px at desktop widths and 64px at widths up to 620px. It derives the Events section label from the subdomain.

Event content can use the documented independent content scope while retaining the shared header/footer:

```html
<body class="events-site" data-swa-theme-scope="isolated">
  <a href="#main">Skip to content</a>
  <main id="main" data-swa-contrast="preserve">...</main>
</body>
```

The shared loader moves its theme stylesheet to the end of the document head. App styles must use appropriate event scope and specificity. Do not rely on load order or unqualified root tokens: for example, canonical Academy CSS defines `--sk-space-12: 6rem`, while the newer brand token file defines `--sk-space-12: 48px`. The independent-content attribute suppresses broad content restyling, but does not prevent root-variable collisions.

The shell publishes `html[data-theme]`, persists the `swa-theme` preference where storage is available, and emits `skunkworksacademy:theme-change`. Both header and footer handle blocked local storage.

### Public account behaviour and excluded opt-ins

Do not include either of these meta flags for this public Events release:

- `swa-identity-shell-session` with content `enabled` activates `academy-property-session.js`.
- `swa-public-return-context` with content `enabled` activates `academy-sign-in-return.js`.

They belong to a separate identity rollout and are intentionally absent here. Without an authorised account integration, the canonical Sign in action remains an ordinary link to `https://portal.skunkworksacademy.com/`. No account object, authenticated flag, workspace role or session is fabricated in the Events page. Local browser fixture execution is not Microsoft sign-in, tenant-isolation or profile-persistence acceptance.

### Fallback shell

The canonical runtime removes old header/footer elements. Use `data-sk-preserve-header` and `data-sk-preserve-footer` on resilient fallback chrome, and hide each fallback only when its matching canonical `.swa-global-nav` or `.swa-global-footer` is present. Do not hide a functioning fallback merely because the first loader script executed. Delayed and failed dependencies must not leave two visible global headers or none at all.

## Deterministic browser fixture contract

The files below are **unmodified copies of actual official source bytes**, not reimplementations or behavioural stubs. They exist only under `tests/fixtures/academy-shell/`; the production loader still uses the canonical remote URL. The manifest records exact source URLs, source commit/blob identities where available, byte counts and SHA-256 hashes.

Academy runtime snapshot: [`skunkworks-academy/www` at 500f2ca7b14e32d54f2e3ac29c5523479e325f17](https://github.com/skunkworks-academy/www/tree/500f2ca7b14e32d54f2e3ac29c5523479e325f17). The GitHub file tool returned base64 data for each pinned source. Decoding was followed by verification against each Git blob SHA; no line-ending or whitespace rewriting was performed. The two corporate PNG master marks were downloaded directly from the URLs linked by the official logo library and copied byte-for-byte.

### URL mirrors

The test server maps `/assets/...` and `/images/...` to the corresponding paths under `tests/fixtures/academy-shell/`. Query parameters are retained in the manifest; file resolution uses the URL pathname. The initial external compatibility-script request is fulfilled from `assets/academy-navigation.js`, after which the unchanged runtime detects localhost and requests its remaining dependencies from the local origin.

| Mirrored URL path | Bytes | SHA-256 |
|---|---:|---|
| `/assets/academy-navigation.js` | 12426 | `59f425941811b402b83e2c24b5e58fac9ed34a1a0da2ce06fd044b2d55720c91` |
| `/assets/academy-navigation-v11.js` | 29796 | `144ac5942a8043f17d32dd7ff56966fa68dc2e347b9ac01ccdb90d9174c49e01` |
| `/assets/academy-brand-theme.css` | 62131 | `96d0608183d9b9624bb320d93ec194860cad62666cec6035f0573fce39ca7dc5` |
| `/assets/academy-page-contract.js` | 9840 | `e283cf6cc454c5b7e5a70b5d18239afa716973ba4cb5c3b42c3dda40c16a85eb` |
| `/assets/skunkworks-ui.js` | 60417 | `ac8043106c34ad79bcb007d669be5cb9815bb6c4cae1133cc36fe3bd18658e8c` |
| `/assets/skunkworks-footer.js` | 23682 | `873e4048878ee71b21479ca2abf57d8d9f5ad7d7a312d9183ec0352a83f89cd0` |
| `/images/favicon-black.png` | 106039 | `23061c0c0a845f8641f5bdc645ae1b2af34525ba5df485195b13ecbc1ae86668` |
| `/images/logo-white.svg` | 145266 | `5d4acbeb1e445867811d60de5f8a91b8e277cd7513c219c2eb40c4156dcac4a8` |
| `/images/favicon-search.png` | 4068 | `d163e9927772909c23adf818cf89b62e558d63314a7284e2567ac34dafbaf6c3` |
| `/images/favicon-search-dark.png` | 4068 | `d163e9927772909c23adf818cf89b62e558d63314a7284e2567ac34dafbaf6c3` |
| `/images/apple-touch-icon.png` | 8526 | `154cc7b54bda6109f9f17c3d1e8f62af552e837069449e5c31271d1678b2e9aa` |
| `/assets/logo-black.png` | 116725 | `a6ac4ea72260b0082ef88c4cdc7f1a70c13f626314261eafebce4eab1ea5f921` |
| `/assets/logo-white.png` | 271343 | `5fd08cbceed4d15812834f511e9971c04f55d71e5268fdfa550da00dd9f06651` |

See [`manifest.json`](../tests/fixtures/academy-shell/manifest.json) for the exact canonical URLs and immutable upstream source URLs for every file.

### Complete ordinary Events dependency graph

1. `academy-navigation.js` installs `academy-page-contract.js`, `academy-brand-theme.css`, the three favicon/touch images, and `academy-navigation-v11.js`.
2. `academy-navigation-v11.js` installs `skunkworks-ui.js` and `skunkworks-footer.js`.
3. `skunkworks-ui.js` uses `images/favicon-black.png` and `images/logo-white.svg`. The generated icon SVGs are already embedded in the unchanged JS.
4. `academy-brand-theme.css` imports two Google Fonts CSS URLs. Deterministic browser tests fulfil those imports with empty CSS, preserving the original canonical stylesheet bytes and exercising the approved system-font fallback. No Google font bytes are represented as verified fixtures; browser evidence must describe this font mode.
5. The two corporate PNG assets are included for fallback identity checks, separate from the canonical UI's own image paths.

There is no `/css/skunkworks-design-system.css` request in this ordinary Events dependency graph. `academy-theme-conformance.css` is reported as compatibility metadata, not requested by the inspected ordinary loader flow. `academy-learn.css` is conditionally loaded on Learn routes; forms assets are conditional on `/forms` routes. Those routes and the two identity opt-ins are outside this fixture scenario. Tests must fail or explicitly handle unexpected additional requests, rather than silently inventing successful responses.

### Updating fixtures

Resolve an immutable upstream commit first, retrieve source bytes through the approved GitHub connection, and verify each returned blob SHA. Update the full dependency group consistently and regenerate `manifest.json`. Keep canonical JS/CSS unmodified; apply Events integration fixes in Events-owned code. Re-run shell, content, both-theme, keyboard, delayed-script, failed-script and blocked-storage checks against the updated actual runtime.

## Current event source

[Commvault SHIFT](https://www.commvault.com/shift) currently advertises SHIFT 2026 sessions on demand, covering Nashville and Virtual. Its six areas are Cyber Recovery, Identity Resilience, Simplify Hybrid Complexity, AI and Data Security, Leadership and Cloud-Native Resilience. Use “Watch SHIFT on demand” linking to that page. The earlier “recording availability is not confirmed” copy is stale. The original event date must not be promoted as upcoming, and no new live date, end time, price or registration guarantee should be invented.

## Public URL observation

On 3 December 2026, one direct request to `https://events.skunkworksacademy.com/` returned HTTP 503 from this execution network, and the web reader could not open the URL. This is a **network-specific observation**, not proof of a production outage. Successful GitHub Actions deployment checks also do not by themselves prove end-user reachability. Recheck the live HTTPS URL from an independent network before recording public-site availability as verified.
