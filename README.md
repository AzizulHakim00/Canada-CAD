# Canada-CAD

Canada-CAD is a public graduate-study feed and research opportunity directory. Visitors can browse the same feed that members see. Members can create public research profiles, follow topics, write posts, reply, like, share, and bookmark. Their account emails, application stages, notes, and outreach drafts are private.

## Run locally

Install Node.js 24.2 or newer and run:

```sh
npm start
```

Open http://localhost:3000. The app uses Node's HTTP and SQLite modules and needs no package installation, API key, or external database. It creates the database on startup. Browser access from another device requires a reachable host URL.

## Content and matching

- The Fall 2027 directory starts with 11 programs across seven provinces, covering computing, engineering, public health, and management. Each listing links to the institution and marks whether its date was announced for the intake or taken from an annual schedule.
- Explore covers all 13 provinces and territories. The university view and broader designated-institution view share IRCC's public list, with campus cities, DLI numbers, and its graduate-degree indicator. The collection workflow refreshes the list daily. Designation does not establish program availability or individual eligibility.
- The map groups institutions at city centres. Boundaries are simplified from [Natural Earth](https://www.naturalearthdata.com/downloads/50m-cultural-vectors/50m-admin-1-states-provinces/) and city coordinates come from [GeoNames](https://www.geonames.org/export/), licensed CC BY 4.0. Official website links come from [Universities Canada](https://univcan.ca/about-universities-canada/our-members/) where matched. Selected institution-wide ranks use the [QS 2027 edition](https://www.topuniversities.com/qs-top-uni-wur).
- The map supports animated province zoom, keyboard panning, campus city shortcuts, and a map-scoped Study Assistant. It respects the browser's reduced-motion preference.
- The Programs tab adds university-sourced listings for New Brunswick, Newfoundland and Labrador, Prince Edward Island, and Yukon, with institution, province and degree filters. Use the official EduCanada search for the broader catalogue.
- The mixed timeline combines community posts with publisher updates. It has dedicated filters for official updates, universities, funding, and followed topics.
- The Maple Red interface puts the timeline, upcoming deadlines, and source monitor side by side on desktop. On phones, navigation moves to the bottom and the feed uses the full screen width.
- The composer supports a topic, a web link, and one JPEG, PNG, or WebP image up to 768 KB. Images and links are public with their post. Deleting a post also removes its saved image.
- The source monitor tracks the IRCC notices index, EduCanada scholarship announcements, and UBC News. A scheduled GitHub workflow checks these publishers every 30 minutes and publishes a public snapshot to the `public-feed` branch, independently of the website. A failed check retains the last available posts. The deployed site pulls the snapshot at startup and approximately every 90 seconds while awake, and falls back to direct publisher checks if the snapshot becomes unavailable or stale. The open feed checks for changes every 30 seconds.
- The collector checks the 11 official program pages approximately every six hours, retrying unavailable ones after an hour. It extracts explicit Fall 2027 international deadlines from the UBC Computer Science MSc and Saskatchewan MPH pages. For other programs it flags admissions-page changes for review and publishes a link in the feed. The curated directory remains the baseline when an official date cannot be extracted.
- Use the `Collect public study updates` workflow for a manual collection run. The snapshot contains bounded public publisher excerpts, program fingerprints, and check results. It excludes accounts, drafts, and community content.
- Optional Groq briefs summarize newly imported public source excerpts. The timeline labels the generated sentence and keeps the original publisher link. Collection and the timeline work without a model key.
- The Study Assistant searches the curated program catalogue, university directory, and official feed. It returns the supporting links and can draft supervisor emails. With Groq enabled, it sends the question and selected public results to Groq to generate prose. Directory search and source links also work in public preview, including when the model is unavailable. The app keeps chat history in the open page only.
- The opportunity finder uses the directory’s topics, applicant interests, and published dates. It provides matches and source links. No matching score represents an admissions outcome or a professor’s availability.
- The private planner tracks application stages and notes. The outreach template uses your profile and the program’s documented research fit. Replace the prompt with a paper you have read and your own evidence before sending it.

## Public hosting

Run a single Node service using `npm start`, an HTTPS endpoint, and persistent storage for the database. Set these environment variables:

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port. Defaults to 3000. |
| `HOST` | Bind address. Defaults to 0.0.0.0. |
| `PUBLIC_ORIGIN` | Exact public origin for a custom domain. Render's default HTTPS URL is detected automatically. |
| `DATABASE_PATH` | File on the persistent volume, for example `/var/data/canada-cad.sqlite`. Defaults to `data/canada-cad.sqlite`. |
| `PUBLIC_PREVIEW` | Set to 1 to publish read-only browsing and chat on a host with temporary local storage. |
| `DISABLE_NEWS_SYNC` | Set to 1 for offline development. |
| `NEWS_SNAPSHOT_URL` | Optional snapshot URL override. Render defaults to the public GitHub feed branch. |
| `GROQ_API_KEY` | Optional server-side key for the Study Assistant and AI briefs. |
| `GROQ_MODEL` | Optional Study Assistant model override. Defaults to `llama-3.3-70b-versatile` for chat. Set alongside the key to enable AI briefs. |

Keep regular SQLite backups and retain the persistent volume through redeployments. Public traffic is expected to pass through the host's reverse proxy. Authentication throttling is local to the instance and uses the connection address.

Use `npm run check` for the Render build command and `npm start` for the start command. The HTTP health endpoint is `/healthz`.

An operator can review reports from the database host:

```sh
npm run moderate -- list
npm run moderate -- dismiss 123
npm run moderate -- remove 123
```

Use the same `DATABASE_PATH` as the server. Dismiss clears reports on the post. Remove deletes the community post and its associated replies and reactions. Account recovery and verified-email signup require an email provider and are future work.

## Validate

```sh
npm run check
```

## Photo credit

The featured campus photo is [Fall Clock Tower](https://commons.wikimedia.org/wiki/File:Fall_Clock_Tower.jpg) by Taylor Lee Chapman, licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The app displays the Wikimedia 960-pixel version in a wide frame.
