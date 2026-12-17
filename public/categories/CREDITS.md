# Category art: where each file came from

The pillar cards on /about and the category tiles use these images, served from
this repository. Nothing here is hotlinked from another site: the site's
`categories.image_url` column is empty for every category that uses these files,
so `src/lib/category-assets.ts` maps the slug to the local file.

| File | Used for | Style |
| --- | --- | --- |
| `workflows.png` | Automation Agents (`automation`) | dark server room, glowing gears and glass conduits, teal |
| `coding.png` | Code Agents (`coding`) | stacked blocks and code panels, blue/violet |
| `intelligence.png` | Research Agents (`research`) | neural mesh in a dark room, blue |
| `marketing.png` | AI Agent (`ai-agent`); also mapped to the hidden `marketing` category | matching series |
| `content.png` | Writing Agents (`writing`) | matching series |

**Provenance, stated honestly:** these five files entered the repository in
commit `21ecf1f` ("chore: formatting and assets", 8 February 2026). They are the
site's own category art and have been served from this repository since then.
That commit does not record the tool, artist or licence they were made with, so
this file cannot name one.

Two ways to close that: confirm the source and add it to the table above, or
replace the set with art generated for the site, which can then be recorded as
such. Until one of those happens, the honest statement is "original artwork
supplied with the site; licence not recorded in the repository".

The `ai-agent` slug had no entry in `src/lib/category-assets.ts`, so it fell
through to `/categories/default.png`, which does not exist. It maps to
`marketing.png`, the fifth file in the series, and the filename is unchanged
because renaming it would touch the mapping the hidden marketing category uses.

The automation category used to point `image_url` at
`winfomi.com/services/ai agent services/...webp`, a third-party file that 404s
through the image optimizer. That column is now empty and the local
`workflows.png` is used instead, the same way the other two pillars work.
