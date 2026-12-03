import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createCalendar } from '../lib/calendar.mjs';
import { SITE_ORIGIN, validateCatalogue, escapeHtml as h, eventStatus, eventCaption, eventStructuredData } from '../lib/events.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const loader = 'https://skunkworksacademy.com/assets/academy-navigation.js?v=2026.09.08.3&rev=2026.09.08.3';
const dateLabel = date => new Intl.DateTimeFormat('en-ZA', { dateStyle: 'long', timeZone: 'Africa/Johannesburg' }).format(new Date(date));
const statusLabel = status => ({ 'on-demand': 'On demand', upcoming: 'Upcoming', archived: 'Archived' }[status]);

function documentPage({ title, description, path = '/', content, schema, image }) {
  const json = JSON.stringify(schema).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="en-ZA">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="description" content="${h(description)}">
  <meta name="theme-color" content="#03033A">
  <meta name="color-scheme" content="light dark">
  <title>${h(title)} | Skunkworks Academy</title>
  <link rel="canonical" href="${SITE_ORIGIN}${h(path)}">
  <meta property="og:type" content="website">
  <meta property="og:title" content="${h(title)} | Skunkworks Academy">
  <meta property="og:description" content="${h(description)}">
  <meta property="og:url" content="${SITE_ORIGIN}${h(path)}">
  ${image ? `<meta property="og:image" content="${SITE_ORIGIN}/assets/${h(image)}.png">\n  <meta property="og:image:width" content="1080">\n  <meta property="og:image:height" content="1350">` : ''}
  <link rel="stylesheet" href="/tokens.css">
  <link rel="stylesheet" href="/events.css">
  <script defer src="/assets/events.js"></script>
  <script defer src="${loader}" data-skunkworks-global-nav="v10"></script>
  <script type="application/ld+json">${json}</script>
</head>
<body class="events-site" data-swa-theme-scope="isolated">
  <a class="events-skip skip-link" href="#main">Skip to content</a>
  <header class="events-fallback-header" data-sk-preserve-header>
    <div class="events-shell events-fallback-row">
      <a class="events-brand" href="https://www.skunkworksacademy.com/">
        <span class="events-brand-mark"><img class="logo-light" src="/assets/logo-black.png" width="40" height="40" alt=""><img class="logo-dark" src="/assets/logo-white.png" width="40" height="40" alt=""></span>
        <span>Skunkworks <strong>Academy</strong></span>
      </a>
      <div class="events-fallback-controls"><button class="events-theme" type="button" hidden>Dark theme</button><details class="events-fallback-menu"><summary>Menu</summary><nav aria-label="Academy navigation"><a href="/">Events</a><a href="https://www.skunkworksacademy.com/courses">Course catalogue</a><a href="https://portal.skunkworksacademy.com/">Learner portal</a></nav></details></div>
    </div>
  </header>
  <main id="main" tabindex="-1" class="events-main" data-swa-contrast="preserve">
${content}
  </main>
  <footer class="events-fallback-footer" data-sk-preserve-footer><div class="events-shell"><p>Skunkworks Academy · Learn. Connect. Grow.</p><nav aria-label="Footer navigation"><a href="https://www.skunkworksacademy.com/courses">Course catalogue</a><a href="https://portal.skunkworksacademy.com/">Learner portal</a><a href="https://www.skunkworks.africa/">Skunkworks Africa</a></nav></div></footer>
</body>
</html>
`;
}

function schedule(event) {
  if (event.status === 'on-demand') return 'Watch at your own pace';
  if (event.status === 'archived') return 'Past event';
  const time = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Johannesburg' }).format(new Date(event.startsAt));
  return `<time datetime="${h(event.startsAt)}">${h(time)} SAST</time>`;
}

function card(event, asOf) {
  const status = eventStatus(event, asOf);
  const search = [event.title, event.description, event.organiser, ...event.topics].join(' ');
  return `      <article class="events-card" data-event-card data-search="${h(search)}" data-topics="${h(JSON.stringify(event.topics))}" data-event-status="${h(event.status)}"${event.endsAt ? ` data-starts-at="${h(event.startsAt)}" data-ends-at="${h(event.endsAt)}"` : ''}>
        <div class="events-card-copy"><div class="events-card-meta"><span class="events-badge" data-status-label>${statusLabel(status)}</span><span>${h(event.type)} · ${h(event.format)}</span></div>
          <p class="events-eyebrow">${h(event.organiser)}</p><h3><a href="/events/${h(event.id)}/">${h(event.title)}</a></h3>
          <p class="events-card-tagline">${h(event.tagline || event.title)}</p><p>${h(event.description)}</p>
          <p class="events-schedule">${schedule(event)}</p><ul class="events-tags" aria-label="Event topics">${event.topics.slice(0, 3).map(topic => `<li>${h(topic)}</li>`).join('')}</ul>
          <a class="events-button" href="/events/${h(event.id)}/">Explore event <span aria-hidden="true">↗</span><span class="events-sr-only">: ${h(event.title)}</span></a>
        </div>${event.artwork ? `<a class="events-card-art" href="/events/${h(event.id)}/" tabindex="-1" aria-hidden="true"><img src="/assets/${h(event.artwork)}.png" width="1080" height="1350" alt="" loading="lazy"></a>` : ''}
      </article>`;
}

function home(catalogue) {
  const topics = [...new Set(catalogue.events.flatMap(event => event.topics))].sort();
  const description = 'Discover Skunkworks Academy events and partner sessions. Explore upcoming learning experiences, on-demand sessions and the event archive.';
  return documentPage({ title: 'Events', description, schema: { '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'Skunkworks Academy Events', url: SITE_ORIGIN + '/', description, mainEntity: { '@type': 'ItemList', itemListElement: catalogue.events.map((event, i) => ({ '@type': 'ListItem', position: i + 1, name: event.title, url: `${SITE_ORIGIN}/events/${event.id}/` })) } }, content: `
    <section class="events-hero events-shell" aria-labelledby="hero-title">
      <div><p class="events-eyebrow">Skunkworks Academy / Events</p><h1 id="hero-title">Learn. Connect.<br>Build what’s next.</h1><p class="events-lead">Ideas worth exploring. Conversations worth having. Find your next learning experience.</p><a class="events-button" href="#events">Explore events <span aria-hidden="true">↓</span></a></div>
      <aside class="events-hero-note"><p class="events-eyebrow">Learning, on your terms</p><h2>Bring a fresh<br>perspective back.</h2><p>Explore partner sessions and practical ideas for your team, your work and your next step.</p><span class="events-accent" aria-hidden="true"></span><a href="#events">Find a session <span aria-hidden="true">↗</span></a></aside>
    </section>
    <section class="events-catalogue events-shell" id="events" aria-labelledby="events-title" tabindex="-1">
      <div class="events-section-heading"><div><p class="events-eyebrow">Keep moving forward</p><h2 id="events-title">Find your next perspective.</h2></div><p>Browse confirmed sessions. New events will appear here as they are announced.</p></div>
      <form id="event-filters" class="events-filters" role="search" aria-label="Filter events" hidden>
        <div class="events-field events-search-field"><label for="event-search">Search events</label><input type="search" id="event-search" name="q" placeholder="Try cyber recovery or Commvault" maxlength="180" autocomplete="off"></div>
        <div class="events-field"><label for="event-status">Availability</label><select id="event-status" name="status"><option value="all">All events</option><option value="upcoming">Upcoming</option><option value="on-demand">On demand</option><option value="archived">Archive</option></select></div>
        <div class="events-field"><label for="event-topic">Topic</label><select id="event-topic" name="topic"><option value="all">All topics</option>${topics.map(topic => `<option value="${h(topic)}">${h(topic)}</option>`).join('')}</select></div>
        <button id="clear-filters" class="events-button events-button-secondary" type="button">Clear filters</button>
      </form>
      <div id="results-summary" class="events-results" role="status" aria-live="polite" aria-atomic="true">${catalogue.events.length} ${catalogue.events.length === 1 ? 'event' : 'events'} available</div>
      <div class="events-list">${catalogue.events.map(event => card(event, Date.parse(catalogue.asOf))).join('\n')}</div>
      <div id="no-results" class="events-empty" hidden><h3>No events match those filters.</h3><p>Try another topic or clear the filters to see all sessions.</p><button class="events-button events-button-secondary" type="button" data-reset-filters>Show all events</button></div>
      <noscript><p class="events-note">All events are shown. You can open event pages and download sharing artwork without JavaScript.</p></noscript>
    </section>
    <section class="events-next events-shell"><div><p class="events-eyebrow">Keep learning</p><h2>Turn a new idea into your next skill.</h2><p>Find courses and learning pathways across the Academy.</p></div><a class="events-button events-button-secondary" href="https://www.skunkworksacademy.com/courses">Explore the course catalogue <span aria-hidden="true">↗</span></a></section>
` });
}

function detail(event, asOf) {
  const caption = eventCaption(event);
  const status = eventStatus(event, asOf);
  const onDemand = event.status === 'on-demand';
  const action = onDemand ? (event.ctaLabel || 'Watch on demand') : status === 'upcoming' ? (event.ctaLabel || 'View details and register') : 'Visit event organiser';
  return documentPage({ title: event.title, description: event.description, path: `/events/${event.id}/`, image: event.artwork, schema: eventStructuredData(event), content: `
    <div class="events-shell events-breadcrumb"><a href="/">All events</a><span aria-hidden="true"> / </span><span>${h(event.title)}</span></div>
    <article class="events-detail events-shell" data-event-detail data-event-status="${h(event.status)}"${event.endsAt ? ` data-ends-at="${h(event.endsAt)}"` : ''}>
      <section class="events-detail-hero"><div><p class="events-eyebrow">${h(event.type)} / ${h(event.organiser)}</p><span class="events-badge" data-status-label>${statusLabel(status)}</span><h1>${h(event.title)}</h1><p class="events-detail-tagline">${h(event.tagline || event.title)}</p><p class="events-lead">${h(event.description)}</p><div class="events-actions"><a class="events-button" href="${h(event.url)}"${event.status === 'scheduled' ? ' data-registration-link' : ''}>${h(action)} <span aria-hidden="true">↗</span></a>${event.status === 'scheduled' && status === 'upcoming' ? `<a class="events-button events-button-secondary" href="/events/${h(event.id)}/event.ics" download data-calendar-link>Add to calendar</a>` : ''}</div><p class="events-note">Sessions are provided by ${h(event.organiser)}. Viewing${onDemand ? '' : ' or registration'} takes place on the organiser’s website.</p></div><aside class="events-session-facts"><p class="events-eyebrow">At a glance</p><dl><div><dt>Availability</dt><dd>${schedule(event)}</dd></div><div><dt>Format</dt><dd>${h(event.format)}</dd></div><div><dt>Organiser</dt><dd>${h(event.organiser)}</dd></div>${event.tracks?.length ? `<div><dt>Explore</dt><dd>${event.tracks.length} session tracks</dd></div>` : ''}</dl></aside></section>
      <section class="events-detail-section" aria-labelledby="audience-title"><p class="events-eyebrow">Who it’s for</p><h2 id="audience-title">Who should explore this?</h2><p>${h(event.audience || 'Anyone interested in this topic.')}</p><div class="events-callout"><strong>Make it useful.</strong><p>Choose one session, note one idea and bring it into your next team conversation.</p></div></section>
      ${event.tracks?.length ? `<section class="events-detail-section" aria-labelledby="tracks-title"><p class="events-eyebrow">Build your perspective</p><h2 id="tracks-title">Explore the session tracks.</h2><div class="events-tracks">${event.tracks.map((track, i) => `<article><span class="events-track-number" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><h3>${h(track.title)}</h3><p>${h(track.description)}</p></article>`).join('')}</div></section>` : ''}
      <section class="events-detail-section" aria-labelledby="sharing-title"><p class="events-eyebrow">Keep the conversation moving</p><h2 id="sharing-title">Share it with your network.</h2><p>Use the prepared caption${event.artwork ? ' and attach the portrait image' : ''} when you share.</p><div class="events-sharing">
        ${event.artwork ? `<figure><img class="events-share-image" src="/assets/${h(event.artwork)}.png" alt="${h(event.imageAlt)}" width="1080" height="1350" loading="lazy"><figcaption>1080 × 1350 · Portrait social card</figcaption><div class="events-actions"><a class="events-button" href="/assets/${h(event.artwork)}.png" download>Download PNG</a><a class="events-button events-button-secondary" href="/assets/${h(event.artwork)}.svg" download>Download SVG</a></div></figure>` : ''}
        <div><label for="share-text">Social post</label><textarea id="share-text" rows="11" readonly>${h(caption)}</textarea><div class="events-actions"><button class="events-button" type="button" id="copy-share" hidden>Copy caption</button><button class="events-button events-button-secondary" type="button" id="select-share" hidden>Select text</button><a class="events-button events-button-secondary" id="whatsapp-share" href="https://wa.me/?text=${encodeURIComponent(caption)}" target="_blank" rel="noopener noreferrer">Share on WhatsApp <span class="events-sr-only">(opens a new tab)</span><span aria-hidden="true">↗</span></a></div><p id="share-status" class="events-note" role="status" aria-live="polite">Select and copy the caption above, or open it in WhatsApp to choose your recipients.</p>${event.artwork ? `<p class="events-note">Attach the downloaded PNG separately in WhatsApp.</p><label for="image-alt">Image description / alt text</label><textarea id="image-alt" rows="3" readonly>${h(event.imageAlt)}</textarea>` : ''}</div>
      </div></section>
      <p class="events-source">Event information checked ${h(dateLabel(event.verifiedAt))} against <a href="${h(event.sourceUrl)}">${h(event.organiser)}’s official event page</a>.</p>
    </article>
` });
}

export async function build({ check = false } = {}) {
  const catalogue = validateCatalogue(JSON.parse(await readFile(resolve(root, 'data/events.json'), 'utf8')));
  const asOf = Date.parse(catalogue.asOf);
  const output = new Map([['index.html', home(catalogue)]]);
  for (const event of catalogue.events) {
    output.set(`events/${event.id}/index.html`, detail(event, asOf));
    if (event.artwork) for (const extension of ['png', 'svg']) await access(resolve(root, `assets/${event.artwork}.${extension}`));
    const calendar = createCalendar(event);
    if (calendar && eventStatus(event, asOf) === 'upcoming') output.set(`events/${event.id}/event.ics`, calendar);
  }
  output.set('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${['/', ...catalogue.events.map(event => `/events/${event.id}/`)].map(path => `  <url><loc>${SITE_ORIGIN}${path}</loc><lastmod>${catalogue.reviewedAt}</lastmod></url>`).join('\n')}\n</urlset>\n`);
  output.set('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${SITE_ORIGIN}/sitemap.xml\n`);
  const previousManifest = await readFile(resolve(root, 'generated-files.json'), 'utf8').then(JSON.parse).catch(error => { if (error.code === 'ENOENT') return []; throw error; });
  if (!Array.isArray(previousManifest) || new Set(previousManifest).size !== previousManifest.length || previousManifest.some(path => typeof path !== 'string' || !/^(index\.html|sitemap\.xml|robots\.txt|events\/[a-z0-9-]+\/(index\.html|event\.ics))$/.test(path))) throw new Error('Invalid generated-file manifest; refusing to update published paths');
  for (const previous of previousManifest) if (!output.has(previous) && previous !== 'generated-files.json') {
    if (check) throw new Error(`Stale generated file: ${previous}`);
    if (!/^events\/[a-z0-9-]+\/(index\.html|event\.ics)$/.test(previous)) throw new Error('Refusing to remove unexpected generated path');
    const { unlink } = await import('node:fs/promises'); await unlink(resolve(root, previous)).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
  const manifest = JSON.stringify([...output.keys()].sort(), null, 2) + '\n';
  output.set('generated-files.json', manifest);
  for (const [path, content] of output) {
    const target = resolve(root, path);
    if (check) { if (await readFile(target, 'utf8') !== content) throw new Error(`Generated content is stale: ${path}; run npm run build`); }
    else { await mkdir(dirname(target), { recursive: true }); await writeFile(target, content); }
  }
  return [...output.keys()];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const files = await build({ check: process.argv.includes('--check') });
  console.log(`${process.argv.includes('--check') ? 'Verified' : 'Built'} ${files.length} generated files from the event catalogue.`);
}
