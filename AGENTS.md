# AGENTS.md

Guidance for Claude Code (claude.ai/code) in this repository. The site is Simon Amtoft Pedersen's React professional hub, deployed to GitHub Pages at https://amtoft.dev. It evolved from a digital CV to establish Simon as a trusted data science and AI expert and generate inbound opportunities.

Read [VISION.md](VISION.md) for the site's purpose, direction, audience, and guiding principles. Those principles govern all development decisions.

## Development Commands

The site is built with [Vite](https://vitejs.dev/) (migrated from Create React
App).

```bash
# Start the Vite dev server (runs on localhost:4317)
npm start          # alias: npm run dev

# Build production bundle (output goes to build/), then render the
# link-preview images into it. Needs Playwright's Chromium:
# npx playwright install chromium
npm run build

# Preview the production build locally (localhost:4317)
npm run preview

# Run the Playwright end-to-end tests on the default port
npm test

# Run the Playwright suite on the configured localhost:4317 port
npm run test:isolated

# Check source URLs declared in article frontmatter
npm run check:article-sources
```

`Taskfile.yml` wraps these scripts for [Task](https://taskfile.dev): run
`task` to list tasks. `task verify` mirrors `.agent/verify.sh` (build, article
sources, Playwright on a free port, `npm audit`). Tasks depend on `install`,
which reruns `npm ci` only when `package.json` or `package-lock.json` changes.

Deployment is automatic: pushing to `main` triggers the GitHub Actions
workflow in `.github/workflows/static.yml`, which builds the site and
publishes it to GitHub Pages.

### Vite notes

- **Any file containing JSX must use the `.jsx` extension.** Vite 8 replaced
  esbuild with Oxc/Rolldown, which derives the parser language from the file
  extension and offers no way to force JSX parsing in `.js` (Vite's `oxc` option
  deliberately omits `lang`). The old CRA convention of JSX-in-`.js` was
  therefore retired: the 21 affected files were renamed, and `vite.config.js`
  needs no JSX loader configuration at all now. Plain-JS modules (`config.js`,
  `utils/*`, `routes.js`, hooks without JSX) stay `.js`.
  Note the data files carry JSX (`text: <>...</>`), so they are `.jsx` too.
- The app runs in **React Router v8 framework mode** (`@react-router/dev`).
  v8 requires React 19 and Node 22+, and it removes the `react-router-dom`
  package — import everything from `react-router` (browser-only entry points
  like `HydratedRouter` come from `react-router/dom`).
  `vite.config.js` uses the `reactRouter()` plugin (not `@vitejs/plugin-react`);
  `react-router.config.js` sets `ssr: false`, `appDirectory: "src"`,
  `buildDirectory: "build"`, and the `prerender` route list.
- `vite.config.js` pins the dev/preview port to `4317`. The build emits the
  deployable SPA to `build/client` (each prerendered route as static HTML), which
  the GitHub Pages workflow uploads.
- There is no root `index.html` entry: the document shell lives in `src/root.jsx`
  (its `Layout` renders `<head>`/`<body>`). Static assets in `public/` (CNAME,
  404.html, robots.txt, favicon) are copied to the build root verbatim.

## Visual Verification with Playwright

After making visual changes (colors, layout, components), take screenshots to
verify correctness. The dev server must be running on localhost:4317 first.
Playwright never reuses an existing server, so a process already using the
configured port causes a clear startup failure rather than tests running against
the wrong application. Set `PLAYWRIGHT_PORT` to override the configured port.

**What to check after style changes:**
- Correct background, text, and accent colors on all pages
- Nav pill renders with correct glassmorphism and active link color
- Timeline center line and dots look correct
- Modal: correct surface color, backdrop, and tech tag tints
- No layout breakage — check mobile too with `setViewportSize({ width: 390, height: 844 })`

## Architecture

### Architecture notes

Potential future additions are a community section if the volunteering/IDA role grows and confidentiality-safe case studies or project spotlights. Services was intentionally removed; About carries the positioning. Update this documentation when the architecture changes.

### Routing

The site uses React Router v8 in **framework mode** (SPA, `ssr: false`): the route
table is in `src/routes.js` with one route module per page under `src/routes/`.
Routes:

| Path | Component rendered | Nav label |
|---|---|---|
| `/` | `<Header />` (hero only) | - |
| `/about` | `<About />` | About |
| `/work` | `<Work />` | Work |
| `/work/:slug` | `<WorkDetailView />` | - |
| `/background` | `<Timeline />` | Background |
| `/writing` | `<Writing />` | Writing |
| `/writing/:slug` | `<ArticleReadingView />` | - |
| `/events` | `<Events />` | Events |
| `/contact` | `<Contact />` | Contact |

Unknown paths redirect to `/` via a catch-all route module
(`src/routes/catchall.jsx`) whose `clientLoader` throws `redirect("/")`.
The former `/talks` path redirects to `/events` the same way
(`src/routes/talks.jsx`) and stays prerendered so old links keep working.

All routes are prerendered to static HTML at build time, so deep links load
directly and social scrapers get per-route meta. The fixed routes are listed in
`react-router.config.js`; article routes (`/writing/:slug`) are appended to the
prerender list by enumerating the MDX filenames in `src/content/articles/` (each
article's frontmatter `slug` must equal its filename). Work project routes
(`/work/:slug`) are appended the same way from `src/content/work/`.
`public/404.html` is
retained only as a fallback for non-prerendered paths on GitHub Pages.

Per-route `<head>` tags (title, description, OG/Twitter) come from each route
module's `meta()` export, built via the shared `buildMeta()` helper
(`src/utils/meta.js`); `root.jsx`'s shell holds no OG/description literals so
per-route (and per-article) tags are authoritative and not duplicated.

### Link-preview images

`npm run build` ends by running `scripts/og/generate.mjs`, which renders the
`og:image` cards with Playwright into `build/client/og/`. Nothing is committed;
the deploy workflow installs Chromium for this step.

- `og/site.jpg` is the default for every route (`buildMeta()`): portrait,
  name, role and one line of positioning. The portrait is
  `scripts/og/portrait.jpg`, and the line is `SITE_LINE` in the script.
- `og/work/<slug>.png` is the card for `/work/:slug`: industry, title and the
  project's `cover.svg`. A new project gets one with no further wiring. The
  build fails if a title is too long to fit the card.
- `scripts/og/card.html` holds the layout of both cards and loads the fonts
  from `scripts/og/fonts/`.

Articles use the site card. Scrapers do not render SVG, which is why the cards
are rasterised.

### Article system (self-hosted essays)

Article authoring and review follow `docs/article-editorial-guide.md`. In
particular, figures are first-class content rather than material that must be
duplicated in prose, and fast-changing personal workflows should be split from
durable conceptual articles.

Long-form essays are self-hosted MDX. The pipeline (see `vite.config.js`):
`@mdx-js/rollup` compiles `.mdx` at build; `remark-frontmatter` +
`remark-mdx-frontmatter` parse YAML frontmatter into a `frontmatter` export;
`@shikijs/rehype` highlights code blocks at build (no runtime highlighter;
`react-markdown` is deliberately not used because it cannot host inline
interactive React components).

- Content lives in self-contained bundles at
  `src/content/articles/<slug>/index.mdx`. Frontmatter schema: `title`, `dek`,
  `slug`, `series`, `lastUpdated`, `sources: [{ title, url, note? }]`. The slug
  must match the bundle directory. An MDX file may import and embed interactive
  React visuals inline. Validate source URLs with
  `npm run check:article-sources`.
- `src/data/articles.js` auto-discovers articles via `import.meta.glob` (eager),
  sorts newest-first by `lastUpdated`, and exposes `getArticleBySlug`.
- `routes/article.jsx` renders `<ArticleReadingView>` for `/writing/:slug` and
  exports `meta()` (title/OG from frontmatter, `og:type: article`).
- `/writing` (`Writing.jsx`) lists discovered essays as an editorial vertical
  stack (title, dek, "Essay | Last updated `<month year>`"), interleaved
  newest-first with the external op-eds. Meta lines across the site join their
  parts with `MetaParts`, which renders a styled pipe separator.

### Work system (anonymised project showcase)

`/work` presents selected projects without client or employer names. Each
project is tagged with an industry and described by its problem and the
engineering. Do not add a client name, an employer name, or a detail that
identifies either to this section; the Background timeline is where employers
are named.

- Content lives in bundles at `src/content/work/<slug>/index.mdx`. Frontmatter
  schema: `title`, `summary`, `slug`, `industry`, `period`, `order`,
  `technologies: [string]`. The slug must match the bundle directory.
- Each bundle also needs a `cover.svg`: a 640x360 schematic of the project's
  mechanism, shown on the card and at the top of the project page. Covers use
  shapes only, no text (an `<img>` SVG cannot load the site fonts), and the
  hard-coded site palette: `#0b1b3a`, `#4a5873`, `#c9cfd9`, `#fbfbf9` on a
  `#f1f2f0` background, with `#d93a12` for the one thing the drawing is about.
- `src/data/work.js` discovers the bundles via `import.meta.glob` (eager), sorts
  them by `order` ascending, and exposes `getProjectBySlug`.
- `Work.jsx` renders the cards in a two-column grid (one column below 768px).
  `work/WorkDetailView.jsx` renders the project page: header from frontmatter,
  then the MDX body. Styles are in `styles/Work.css`, on top of the
  `.essay-item` and `.article-reading` styles in `Article.css`.
- A project page hosts a live demo the way an article hosts a visual: put the
  React component in the project's bundle folder and import it in the MDX. Give
  it `grid-column: 1 / -1` to span the full width. A demo must run on synthetic
  data, never on client code or data.

### Component Structure

The app uses a multi-page routing architecture:

- **root.jsx**: The framework-mode root. `Layout` renders the document shell
  (`<head>` with SEO/OG/JSON-LD, fonts, favicon, plus `<Meta/>`/`<Links/>` for
  per-route exports); the default export renders the persistent app shell
  (`ReadingProgress`, `Nav`, `BackToTop`, keyboard/swipe nav, `ErrorBoundary`)
  around `<Outlet/>`. `<ScrollRestoration/>` handles scroll on navigation
  (replacing the old `ScrollToTop`). Route modules in `src/routes/` render each
  page.
- **Nav.jsx**: Fixed pill navigation bar — uses `NavLink` for active-link
  highlighting. On `/` starts absolute then transitions to fixed on scroll >60px;
  on all other routes always fixed. Links: About (`/about`) / Work (`/work`) / Background
  (`/background`) / Writing (`/writing`) / Events (`/events`) / Contact
  (`/contact`). Nav order is driven by `config.navigation`; the fixed pill
  centres via `margin:auto` + `width:fit-content` (not `left:50%`, which capped
  its width at half the viewport and wrapped the links). The phone tab bar
  takes its icon and label from `ROUTE_META`; Background is labelled "Career"
  there because seven tabs leave no room for the longer word.
- **PageNav.jsx**: Prev/next navigation rendered at the bottom of each sub-page.
  Derives prev/next from `config.navigation` order by matching the current
  `pathname`. About has next only; Contact has prev only; Work, Background,
  Writing, and Events have both.
- **ScrollToTop.js**: Fires `window.scrollTo(0, 0)` on every route change.
- **Header.jsx**: Hero page (`/`) — tagline, CTA "Let's Talk" button, LinkedIn
  link. Rendered only at the root route.
- **About.jsx**: About page (`/about`) — carries technical practitioner
  positioning.
- **Timeline.jsx**: Background page (`/background`) — merges and displays
  chronological data from three sources (work experience, education,
  volunteering). Renders clickable timeline items that can open modals when they
  contain detailed information. Cards display inline `.timeline-job-title` and
  `.timeline-org-name`.
- **TimelineDetailModal.jsx**: Modal component that displays detailed information
  for timeline items, including key projects (for work experience) and
  coursework tables (for education). Supports keyboard navigation (Escape to
  close) and click-outside-to-close functionality.
- **Writing.jsx**: Writing page (`/writing`) — lists the self-hosted essays
  (discovered from `src/data/articles.js`) as an editorial vertical stack linking
  to `/writing/:slug`, interleaved newest-first with the external op-eds
  (type `article` in `src/data/publicationsEvents.js`) linking out.
- **articles/ArticleReadingView.jsx**: Reading view for `/writing/:slug` — an
  editorial header (kicker meta line, title, dek) from frontmatter, the compiled
  MDX body, and a `Sources` section. Styles in `styles/Article.css`.
- **articles/HarnessController.js**: The seven-lever interactive visual embedded
  inline in the flagship essay's MDX (React port of the throwaway prototype).
- **articles/Sources.jsx**: Renders the `sources` frontmatter as an ordered list.
- **Events.jsx**: Events page (`/events`) — renders `src/data/events.js` in the
  same `.essays-list` style as Writing, one row per entry, sorted by newest
  event. A group (series or recurring conference) row shows its title and
  general description, a meta line with the facts shared by its events (venue,
  event count, date span), plus a "Conference website" link when the group has a
  `link` (the recurring event's page, which shows the next edition) and a
  "Watch all recordings" link when it has a `playlist`; an
  `h3 > button[aria-expanded]` toggles an inline
  accordion listing its events newest-first (date, venue, description,
  metrics, and event, programme, and recording links). The event panel is always rendered
  (`hidden` while closed) so it is in the prerendered HTML. A one-off event is a
  plain row linking out. Styles live in `PublicationsEvents.css`.
  Reveal-on-scroll fade-in for Writing and Events comes from the
  `useRevealOnScroll` hook (`src/utils/`).
- **Contact.jsx**: Contact page (`/contact`) — "Let's Talk" heading, email and
  social links.
- **Footer.js**: Site footer — rendered on all routes outside the route tree.
- **ErrorBoundary.jsx**: Wraps components to catch and handle React errors
  gracefully.
- **Data files** (`src/data/`): Content is separated from presentation logic in
  dedicated data files (workExperience.jsx, education.jsx, volunteering.jsx,
  publicationsEvents.js, events.js)
- **config.js**: Central configuration file containing personal information
  (name, title, email, LinkedIn, GitHub) and navigation items

Sub-pages are wrapped in `<main className="main-content page-content">` which
applies `padding-top: 80px` (defined in `App.css`) to clear the fixed nav.

### Timeline system

`Timeline.jsx` merges `workExperience.jsx`, `education.jsx`, and `volunteering.jsx`, sorts by `getComparableTime()`, alternates items left and right, and uses Intersection Observer to add `is-visible`. Items with `projects` or `courses` show the "Click to view details" hint and open the detail modal.

`utils/dateFormatter.js` handles ISO (`YYYY-MM`, `YYYY-MM-DD`), named-month (`MMM YYYY`), year-only, semester (`YYYY spring` / `YYYY fall`), and case-insensitive `"now"` dates. It exports `parseFlexibleDate`, `formatDisplayDate`, `formatDisplayRange`, `getComparableTime`, and `getNumericalYear`.

### Data File Schema

Each item in the data files should have:
- `start`: Start date (string, flexible format)
- `end`: End date (string, flexible format, or "now")
- `text`: JSX content with description (can include links)
- `icon`: Imported image/logo

**Work Experience specific fields:**
- `jobTitle`: Job position title
- `companyName`: Company/organization name
- `projects` (optional; currently unused, because projects are presented on
  `/work` instead and must not be duplicated here): Array of project objects with:
  - `name`: Project name
  - `years`: Project timeline (string)
  - `description`: Project description
  - `technologies`: Array of technology/skill strings

**Education specific fields:**
- `degree`: Degree name (e.g., "MSc in Electrical Engineering")
- `institution`: Institution name
- `courses` (optional): Array of course objects with:
  - `number`: Course number/code
  - `name`: Course name
  - `description`: Course description

**Note**: Timeline items with `projects` or `courses` arrays will automatically
become clickable and open a modal displaying the detailed information.

### Modal system

`TimelineDetailModal` is conditionally rendered for items with `projects` or `courses`. It uses React hooks, displays the item header and description, project cards or a responsive coursework table (number, name, description), closes on Escape or backdrop click, prevents body scroll, and is styled in `TimelineDetailModal.css` with transitions.

### Styling

Styles are organized by component in `src/styles/`:
- Component-specific CSS files match component names (e.g., `Timeline.css`,
  `TimelineDetailModal.css`, `Header.css`)
- FontAwesome icons are loaded globally in `src/root.jsx`
- Uses custom CSS with responsive design patterns
- Modal styling includes backdrop blur effects, smooth transitions, and
  responsive layouts

## Deployment

The site is deployed by the GitHub Actions workflow
(`.github/workflows/static.yml`), which builds the project and publishes the
`build/` folder to GitHub Pages on every push to `main`. The Pages source is
configured as "GitHub Actions" (not "Deploy from a branch").

## Content Updates

To update site content:

**Personal Information** (config.js):
- Edit `src/config.js` to update name, title, subtitle, email, LinkedIn handle,
  GitHub URL, and navigation items

**Timeline content** (workExperience.jsx, education.jsx, or volunteering.jsx):
1. Edit the relevant data file in `src/data/`
2. Add/import logo images to `src/assets/` if needed
3. Follow the flexible date format - the parser handles various formats
   automatically
4. For current/ongoing items, use `end: "now"` to display "Now" in the timeline
5. To add detailed modal content:
   - For work experience: do not add a `projects` array; add the project to
     `/work` instead (see "Work projects" below)
   - For education: add a `courses` array with course information
   - Timeline items with these arrays will automatically become clickable and
     open a modal

**Work projects** (`src/content/work/`):
- Add a folder `src/content/work/<slug>/` with a `cover.svg` and an `index.mdx`
  that follows the frontmatter schema in "Work system". The card and the page appear with no
  further wiring.
- Remove a project by deleting its folder.

**Publications & Events** (publicationsEvents.js, events.js):
- Edit `src/data/publicationsEvents.js` to add external op-ed articles
- Edit `src/data/events.js` to add events: append an event to an existing group's
  `events`, add a new group, or add a one-off entry (no `events`)

**New content types** (as migration progresses):
- New data files and components will be added as sections are built
- Follow the existing pattern: data in `src/data/`, component in
  `src/components/`, styles in `src/styles/`
- Update this file when new content types are introduced

<!-- BACKLOG.MD GUIDELINES START -->
<!-- backlog.md-instructions-version: 1.50.1 -->
<CRITICAL_INSTRUCTION>

## Backlog.md Workflow

This project uses Backlog.md for task and project management.

**For every user request in this project, run `backlog instructions overview` before answering or taking action.**

Use the overview to decide whether to search, read, create, or update Backlog tasks.

Before task lifecycle actions, read the matching detailed guide:
- `backlog instructions task-creation` before creating or splitting tasks
- `backlog instructions task-execution` before planning, changing status or assignee, adding a plan or implementation notes, or implementing task work
- `backlog instructions task-finalization` before checking acceptance criteria, writing final summaries, or moving tasks to terminal statuses

Use `backlog <command> --help` before running unfamiliar commands. Help shows options, fields, and examples.

Do not edit Backlog task, draft, document, decision, or milestone markdown files directly. Use the `backlog` CLI so metadata, relationships, and history stay consistent.

</CRITICAL_INSTRUCTION>
<!-- BACKLOG.MD GUIDELINES END -->
