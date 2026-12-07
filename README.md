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
- The mixed timeline combines community posts with publisher updates. It has dedicated filters for official updates, universities, funding, and followed topics.
- The Maple Red interface puts the timeline, upcoming deadlines, and source monitor side by side on desktop. On phones, navigation moves to the bottom and the feed uses the full screen width.
- The composer supports a topic, a web link, and one JPEG, PNG, or WebP image up to 768 KB. Images and links are public with their post. Deleting a post also removes its saved image.
- The source monitor tracks the IRCC notices index, EduCanada scholarship announcements, and UBC News. Each source is checked at startup and normally every 30 minutes. A failed check retains the available posts and retries after five minutes. The collectors keep recent relevant stories and use canonical URLs to update an existing post while retaining its discussions and saves. An open feed checks for new or revised posts every 30 seconds.
- Optional Groq briefs summarize newly imported public source excerpts. The timeline labels the generated sentence and keeps the original publisher link. Collection and the timeline work without a model key.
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
| `PUBLIC_PREVIEW` | Set to 1 to publish a browse-only feed on a host with temporary local storage. |
| `DISABLE_NEWS_SYNC` | Set to 1 for offline development. |
| `GROQ_API_KEY` | Optional server-side key for AI briefs. |
| `GROQ_MODEL` | Optional Groq chat model ID. Set alongside the key to enable briefs. |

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
