/* Skunkworks Academy public web-shell compatibility include. */
(function () {
  "use strict";

  var VERSION = "2026.09.08.3";
  var REVISION = "2026.09.08.3";
  var RUNTIME_VERSION = "2026.09.08.3";
  var NAVIGATION_REVISION = "2026.11.29.1";
  var BRAND_THEME_REVISION = "2026.11.05.2";
  var PAGE_CONTRACT_VERSION = "2026.11.05.2";
  var FOOTER_REVISION = "2026.11.20.2";
  var BRAND_THEME_VERSION = "2026.09.08.3";
  var THEME_CONFORMANCE_VERSION = "2026.09.08.3";
  var LEARN_THEME_VERSION = "2026.08.25.1";
  var CANONICAL_ROOT = "https://skunkworksacademy.com/assets/";
  var PUBLIC_ROOT = "https://www.skunkworksacademy.com/";
  var host = String(window.location && window.location.hostname || "").toLowerCase();
  var pathname = String(window.location && window.location.pathname || "/").toLowerCase();
  var isLocalPreview = host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
  var isApexAlias = host === "skunkworksacademy.com" || host === "www.skunkworksacademy.com";
  var ORIGIN_ROOT = (isApexAlias || isLocalPreview)
    ? window.location.origin.replace(/\/$/, "") + "/"
    : PUBLIC_ROOT;
  var PRIMARY_ROOT = (isApexAlias || isLocalPreview)
    ? ORIGIN_ROOT + "assets/"
    : CANONICAL_ROOT;
  var BRAND_THEME_ROOT = isLocalPreview ? ORIGIN_ROOT : PUBLIC_ROOT;

  if (typeof document === "undefined") return;
  // Navigation hints are separate from the property session rollout.
  // This meta is intentionally absent from production HTML until the
  // receiving Portal release and real Entra acceptance are approved.
  if (document.querySelector('meta[name="swa-public-return-context"][content="enabled"]') &&
      !document.querySelector('script[data-academy-sign-in-return]')) {
    var signInReturn = document.createElement("script");
    signInReturn.src = ORIGIN_ROOT + "assets/academy-sign-in-return.js?v=2026.12.01.1";
    signInReturn.defer = true;
    signInReturn.referrerPolicy = "strict-origin-when-cross-origin";
    signInReturn.setAttribute("data-academy-sign-in-return", "v1");
    (document.head || document.documentElement).appendChild(signInReturn);
  }
  installCanonicalFavicons();
  // Docusaurus controls its own React-managed document layout. The legacy
  // global navigation MutationObserver removes/reparents its chrome and can
  // crash hydrated exercises. Keep the Academy CSS/theme, but do not install
  // the DOM-mutating legacy shell on course-catalog routes.
  if (pathname === "/courses" || pathname.startsWith("/courses/") || pathname.startsWith("/digital-platform-courses/")) return;


  function isLearnSurface() {
    if ([
      "microsoft.skunkworksacademy.com",
      "ibm.skunkworksacademy.com",
      "security.skunkworksacademy.com"
    ].indexOf(host) !== -1) return true;

    if (!(isApexAlias || isLocalPreview)) return false;
    return /^\/(learn|courses|learning-paths|self-paced|instructor-led|comptia|cisco)(?:\/|$)/.test(pathname);
  }

  function isLearnLandingSurface() {
    if ([
      "microsoft.skunkworksacademy.com",
      "ibm.skunkworksacademy.com",
      "security.skunkworksacademy.com"
    ].indexOf(host) !== -1) return pathname === "/" || pathname === "";

    if (!(isApexAlias || isLocalPreview)) return false;
    return /^\/(learn|courses|learning-paths|self-paced|instructor-led|comptia|cisco)\/?$/.test(pathname);
  }

  function installTouchIcon(head) {
    var expected = ORIGIN_ROOT + "images/apple-touch-icon.png?v=2026.11.05.2";
    var icons = Array.prototype.slice.call(document.querySelectorAll('link[rel="apple-touch-icon"], link[rel="apple-touch-icon-precomposed"]'));
    if (icons.length === 1 && icons[0].getAttribute("href") === expected && icons[0].getAttribute("sizes") === "180x180") return;
    icons.forEach(function (node) { node.remove(); });
    var touch = document.createElement("link");
    touch.rel = "apple-touch-icon"; touch.href = expected; touch.sizes = "180x180";
    touch.setAttribute("data-skunkworks-touch-icon", "canonical");
    head.appendChild(touch);
  }

  function installCanonicalFavicons() {
    var head = document.head || document.documentElement;
    if (!head) return;
    installTouchIcon(head);
    if (document.querySelector('link[data-skunkworks-favicon-revision="2026.11.05.2"]')) return;

    Array.prototype.slice.call(document.querySelectorAll('link[rel~="icon"], link[rel="shortcut icon"]'))
      .forEach(function (node) {
        if (node.parentNode) node.parentNode.removeChild(node);
      });

    [
      { rel: "icon", href: ORIGIN_ROOT + "images/favicon-search.png?v=2026.11.05.2", media: "", sizes: "96x96" },
      { rel: "shortcut icon", href: ORIGIN_ROOT + "images/favicon-search.png?v=2026.11.05.2", media: "", sizes: "" },
      { rel: "icon", href: ORIGIN_ROOT + "images/favicon-search.png?v=2026.11.05.2", media: "(prefers-color-scheme: light)", sizes: "96x96" },
      { rel: "icon", href: ORIGIN_ROOT + "images/favicon-search-dark.png?v=2026.11.05.2", media: "(prefers-color-scheme: dark)", sizes: "96x96" }
    ].forEach(function (icon) {
      var link = document.createElement("link");
      link.rel = icon.rel;
      link.type = "image/png";
      link.href = icon.href;
      if (icon.media) link.media = icon.media;
      if (icon.sizes) link.sizes = icon.sizes;
      link.setAttribute("data-skunkworks-favicon", "canonical");
      link.setAttribute("data-skunkworks-favicon-revision", "2026.11.05.2");
      head.appendChild(link);
    });
  }

  function applyDeclaredTheme() {
    var root = document.documentElement;
    if (!root || root.hasAttribute("data-theme")) return;

    var meta = document.querySelector('meta[name="color-scheme"]');
    var declared = meta ? String(meta.getAttribute("content") || "").toLowerCase().trim() : "";
    var hasDark = /(^|\s)dark(\s|$)/.test(declared);
    var hasLight = /(^|\s)light(\s|$)/.test(declared);

    /* Respect pages that explicitly declare a single visual mode. Pages that
       support both modes continue to follow the user's OS preference. */
    if (hasDark && !hasLight) root.setAttribute("data-theme", "dark");
    if (hasLight && !hasDark) root.setAttribute("data-theme", "light");
  }

  function applyIndependentThemeScope() {
    if (isApexAlias || isLocalPreview || !document.body) return;
    if (document.body.getAttribute("data-swa-theme-scope") === "isolated") return;

    /* Cross-property pages can keep their own content palette while still
       consuming the canonical Academy header/footer. Explicit contrast
       preservation is the signal that the page owns its foreground/surface
       pairings and must not inherit the global OS dark palette. */
    if (document.querySelector('main[data-swa-contrast="preserve"]')) {
      document.body.setAttribute("data-swa-theme-scope", "isolated");
    }
  }

  function installPageContract() {
    var head = document.head || document.documentElement;
    if (!head) return;

    var runtimeSrc = ORIGIN_ROOT + "assets/academy-page-contract.js?v=" + PAGE_CONTRACT_VERSION;
    var runtime = document.querySelector('script[data-skunkworks-page-contract="runtime"]');
    if (!runtime) {
      runtime = document.createElement("script");
      runtime.defer = true;
      runtime.setAttribute("data-skunkworks-page-contract", "runtime");
      head.appendChild(runtime);
    }
    if (runtime.getAttribute("src") !== runtimeSrc) runtime.setAttribute("src", runtimeSrc);
  }

  function installBrandTheme(moveToEnd) {
    var head = document.head || document.documentElement;
    if (!head) return null;

    var href = BRAND_THEME_ROOT + "assets/academy-brand-theme.css?v=" + BRAND_THEME_VERSION + "&rev=" + BRAND_THEME_REVISION;
    var link = document.querySelector('link[data-skunkworks-brand-theme="canonical"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.setAttribute("data-skunkworks-brand-theme", "canonical");
      head.appendChild(link);
    }
    if (link.getAttribute("href") !== href) link.setAttribute("href", href);
    if (moveToEnd && link.parentNode === head) head.appendChild(link);
    return link;
  }

  function isLearnSurface() {
    if (host === "microsoft.skunkworksacademy.com" || host === "ibm.skunkworksacademy.com" || host === "security.skunkworksacademy.com") {
      return true;
    }

    if (!(isApexAlias || isLocalPreview)) return false;

    return [
      "/learn",
      "/courses",
      "/learning-paths",
      "/self-paced",
      "/instructor-led",
      "/comptia",
      "/cisco"
    ].some(function (prefix) {
      return pathname === prefix || pathname.indexOf(prefix + "/") === 0 || pathname.indexOf(prefix + ".html") === 0;
    });
  }

  function markLearnSurface() {
    if (!isLearnSurface() || !document.body) return;
    document.body.classList.add("swa-learn-page");
    document.body.setAttribute("data-swa-section", "learn");
  }

  function installLearnTheme(moveToEnd) {
    if (!isLearnSurface()) return null;

    var head = document.head || document.documentElement;
    if (!head) return null;

    markLearnSurface();

    var href = PUBLIC_ROOT + "assets/academy-learn.css?v=" + LEARN_THEME_VERSION;
    var link = document.querySelector('link[data-skunkworks-learn-theme="v1"]');
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.setAttribute("data-skunkworks-learn-theme", "v1");
      head.appendChild(link);
    }
    if (link.getAttribute("href") !== href) link.setAttribute("href", href);
    if (moveToEnd && link.parentNode === head) head.appendChild(link);
    return link;
  }

  applyDeclaredTheme();
  applyIndependentThemeScope();
  installCanonicalFavicons();
  installPageContract();
  installBrandTheme(false);
  installLearnTheme(false);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () {
      applyDeclaredTheme();
      applyIndependentThemeScope();
      installCanonicalFavicons();
      installPageContract();
      installBrandTheme(true);
      installLearnTheme(true);
    }, { once: true });
  } else {
    markLearnSurface();
  }

  if (document.querySelector('script[data-skunkworks-global-nav-runtime="v11"]')) {
    installBrandTheme(true);
    installLearnTheme(true);
    return;
  }

  var primarySrc = PRIMARY_ROOT + "academy-navigation-v11.js?v=" + RUNTIME_VERSION + "&rev=" + FOOTER_REVISION + "&nav=" + NAVIGATION_REVISION;
  var fallbackSrc = CANONICAL_ROOT + "academy-navigation-v11.js?v=" + RUNTIME_VERSION + "&rev=" + FOOTER_REVISION + "&nav=" + NAVIGATION_REVISION;
  var script = document.createElement("script");
  script.defer = true;
  script.src = primarySrc;
  script.referrerPolicy = "strict-origin-when-cross-origin";
  script.setAttribute("data-skunkworks-global-nav-runtime", "v11");
  script.setAttribute("data-skunkworks-global-nav-version", RUNTIME_VERSION);

  script.addEventListener("load", function () {
    /* academy-navigation-v11 injects the consolidated Academy theme. Move the
       Learn layer after it so specialised tokens win deterministically. */
    installBrandTheme(true);
    installLearnTheme(true);
  });

  if (!isLocalPreview && primarySrc !== fallbackSrc) {
    script.addEventListener("error", function () {
      if (script.src !== fallbackSrc) script.src = fallbackSrc;
    });
  }

  window.SKUNKWORKS_ACADEMY_SHELL_BOOTSTRAP = {
    version: VERSION,
    revision: REVISION,
    runtimeVersion: RUNTIME_VERSION,
    runtime: primarySrc,
    pageContractVersion: PAGE_CONTRACT_VERSION,
    pageContractRuntime: ORIGIN_ROOT + "assets/academy-page-contract.js?v=" + PAGE_CONTRACT_VERSION,
    brandThemeVersion: BRAND_THEME_VERSION,
    brandTheme: BRAND_THEME_ROOT + "assets/academy-brand-theme.css?v=" + BRAND_THEME_VERSION + "&rev=" + BRAND_THEME_REVISION,
    themeConformanceVersion: THEME_CONFORMANCE_VERSION,
    themeConformance: ORIGIN_ROOT + "assets/academy-theme-conformance.css?v=" + THEME_CONFORMANCE_VERSION,
    learnThemeVersion: LEARN_THEME_VERSION,
    learnTheme: PUBLIC_ROOT + "assets/academy-learn.css?v=" + LEARN_THEME_VERSION,
    learnSurface: isLearnSurface(),
    bodyBackground: "theme-owned",
    faviconLight: ORIGIN_ROOT + "images/favicon-search.png?v=2026.11.05.2",
    faviconDark: ORIGIN_ROOT + "images/favicon-search-dark.png?v=2026.11.05.2"
  };

  (document.head || document.documentElement).appendChild(script);
})();

