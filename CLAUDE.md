# CLAUDE.md

Guidance for Claude Code when working in this repository.

## What this is

"Afternoon" is a Hebrew (RTL), mobile-first web app for parents of children aged 3-4. It gives short real-world home games in five developmental worlds. It is an enrichment tool: never word anything as diagnosis, treatment or a promise.

Plain HTML/CSS/JS, no build step, no dependencies, no backend. Data stays in `localStorage`. Run with `python3 -m http.server 8420` (it must be served, because `content.json` is fetched).

## Files

- `content.json` - all content: 5 worlds x 2 age windows (36, 42 months) x 8 abilities, badges, weekly challenges
- `app.js` - screens and flow | `js/state.js` - saved data and progress rules
- `js/rig.js` - animation engine and the Tofi rig | `js/scenes.js` - one acted scene per `game.category`
- `js/land.js` - illustrated worlds, journey map | `js/tools.js` - on-screen game helpers | `js/fx.js` - sound, voice, particles | `js/share.js` - share cards
- `sw.js` - offline cache: bump `CACHE` when adding files

## Core architectural principle: content separated from code

All question/activity/badge content must live in a separate data file (`content.json`), never hardcoded into app logic. When content for additional domains is ready, only the data file should need to change — the code that renders it should not.

## Critical content rule: no generic answer labels

Do not use generic answers like "Yes / Sometimes / Not yet" for binary motor-skill questions (e.g. jumping) — parents can't judge what "sometimes jumps with both feet" means in the abstract. Every question in `content.json` must instead have an `answers` field with 3 objects, each with full, question-specific descriptive text (not a generic label) plus a score. Example for "jump in place, feet together":
- "Jumps consistently, both feet leave and land together" (full score)
- "Tries to jump but feet don't stay together, or only succeeds sometimes" (partial score)
- "Doesn't attempt to jump at all, or marches in place instead" (score 0)

Each of these full sentences is shown as its own button — the parent picks the sentence that best describes their child, not an abstract Yes/Sometimes/No choice. If asked to build an example before final content is ready, re-surface this rule rather than falling back to generic labels.

## Content rules

- Child gender is written as tokens: `{male|female}`, e.g. `{קופץ|קופצת}`. Never use slashes. Parents are addressed in plural.
- A game variant must be a real sensory change (another object, layout or role). Never "imagine this cup is a castle" with nothing visibly different. Use only objects found in almost every home.
- Children pick a card by its picture. `game.card` (one or two emoji) shows Tofi with that object; without it the acted scene of `game.category` plays. Inside one age window every ability needs a different, truthful picture.
- `variant.tool` overrides `ability.tool`; `null` hides it. `variant.video = {src, poster, captions: [[second, text]], sounds: [[second, name, loudness]], end}` puts a film at the head of the play card: it starts by itself, plays twice, then shows "שוב" (silent square mp4 720x720, 9-11 seconds, under 900 KB, no faces, no logos). Captions are app text, never burned in; sounds are names from `Sound.film` in `js/fx.js`, played by the app in step with the film, and follow the sound setting. If the film cannot load, the drawn scene returns.
- The game page shows `variant.lead` (one sentence, up to 14 words), `ability.brief[level-1]` (or `variant.now`) as the "הפעם" line and `variant.safe` (risk of this exact variant; "" means none). Items only an adult may bring are listed in `variant.adult`.
- The level lives inside the task. Under the game name a quiet line says "רמה N" with N grown leaves; never draw missing leaves or "N מתוך 5" (it reads as a score). `variant.open` = one fixed opening sentence, `variant.at[level-1]` = what the child does at this level (full sentence; support words stay). A step may hold parts for some levels: `<1-2|text><3|text>`; `atLevel()` in `js/things.js` shows only what fits. Games without `at` still show the old "הפעם" line. The background tint deepens with the level as atmosphere only.
- Every variant needs a `gist`: one plain sentence on who does what and what the fun is. Steps name who acts ("אתם..." / "{הילד|הילדה}..."). Test: a tired parent reads once and can start.
- `skill` + `helps` say what is practised and where it helps in daily life. Careful wording, no promises.
- `success` holds three result sentences specific to the ability (clear / partial / struggling). They follow the same "no generic labels" rule.
- Content for all worlds is a draft until approved by the kindergarten teacher, the occupational therapist and the speech therapist. Do not claim professional approval in the app.

## Progress rules

- "Meet the child": right after adding a child, 10 mapping questions (the first 2 abilities of every world), then a starting-point screen. It can be skipped, resumed and extended per world. Any other ability is asked its one question the first time its card is chosen. The answer sets the start level: 2 -> level 5, 1 -> level 3, 0 -> level 1. Asked at every age; never described as assessment or diagnosis.
- Levels advance on success, not attendance: 2 results of clear/partial complete a level. "Struggling" never blocks and never advances; after 2 in a row the app offers an easier way.
- The percentage = levels won by playing out of the levels there were to win; levels granted by the questionnaire do not count. Completing level 5 earns the badge.
- 3 stations are open at a time; completing one opens the next. If the family refuses the offered cards, later stations may be offered; once played they stay open.
- All saved data passes through `sanitize()` in `js/state.js`. A new saved field must be added there or it is dropped.
- Time choice = number of games (1/2/3). For each game the child picks one of two cards.
- An unfinished session is restored for 3 hours. The last answer can be undone from the celebration.
- A child who grows into the 42-month window stays on the started path until the parent moves on.
- `STORAGE_KEY` must stay `afternoonState_v2`, and old saved data must keep loading.
- Tofi's sprout grows with the number of days played and never shrinks. No streak loss, no guilt.

## Design

The name is literal: every session is an afternoon. The sun moves with each game and sets at the end, which is also the natural stopping point. Palette, spacing and motion tokens are at the top of `styles.css`. Respect `prefers-reduced-motion`.

## Out of scope for now

Accounts, server storage, teacher screen, PDF export.
