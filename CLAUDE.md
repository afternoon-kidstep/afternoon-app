# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

This repository currently contains only a project brief (`CLAUDE_briefing_2.md`, in Hebrew). No code has been written yet. There is no build system, package manager, linter, or test suite to run — those will only exist once the app skeleton described below is created. Do not assume any tooling exists; check before running commands like `npm`.

## What this app is

"Afternoon" — a simple web app (plain `index.html`, no backend for now) for parents to track and support developmental milestones for children ages 3-4. The user is the parent, not the child. This phase builds only the skeleton plus one example content domain (gross motor skills / "יער הקפיצות" — "Forest of Jumps"). Other developmental domains will be added later using the same structure.

## Core architectural principle: content separated from code

All question/activity/badge content must live in a separate data file (`content.json`), never hardcoded into app logic. When content for additional domains is ready, only the data file should need to change — the code that renders it should not.

## Critical content rule: no generic answer labels

Do not use generic answers like "Yes / Sometimes / Not yet" for binary motor-skill questions (e.g. jumping) — parents can't judge what "sometimes jumps with both feet" means in the abstract. Every question in `content.json` must instead have an `answers` field with 3 objects, each with full, question-specific descriptive text (not a generic label) plus a score. Example for "jump in place, feet together":
- "Jumps consistently, both feet leave and land together" (full score)
- "Tries to jump but feet don't stay together, or only succeeds sometimes" (partial score)
- "Doesn't attempt to jump at all, or marches in place instead" (score 0)

Each of these full sentences is shown as its own button — the parent picks the sentence that best describes their child, not an abstract Yes/Sometimes/No choice. If asked to build an example before final content is ready, re-surface this rule rather than falling back to generic labels.

## Required MVP screens

1. **Child/profile selection** — list of child profiles (name, age), select before entering the app, ability to add another child.
2. **Home / world selection** — list of "worlds" (developmental domains), each with its own progress bar, shown **in parallel** (not a serial pipeline). Only "Forest of Jumps" (gross motor) is active for now; other domains show as "coming soon" / locked.
3. **Mapping questionnaire** — one question per screen, three question-specific answer texts (see content rule above, not generic Yes/Sometimes/Not yet). The chosen answer sets the starting level in the activity catalog (full score → level 5 / partial → level 3 / zero → level 1).
4. **World screen (journey map)** — all eight skills in a world shown as stations on a path, each with completed/active/locked state, plus an overall world progress bar.
5. **Activity/task screen** — per skill: 5 level cards (not 3) with locked/active/completed state, progress bar advancing 20/40/60/80/100%. No separate "graduation quiz" — instead a "We did it!" button the parent taps after each real-world attempt; after 2-3 cumulative (not necessarily consecutive) repetitions of the same station, it locks in as "completed" and the next level unlocks. Completing level 5 unlocks a badge.
6. **"My Badges" screen** — all collected badges plus placeholders for locked/uncollected badges.

## content.json structure (draft — refine once final content is ready)

Each question needs: id, age window, question text (used internally / as a screen title only — never shown as a literal question), an `answers` field with 3 objects (full text + score: 2/1/0 — see content rule above), and three activity levels (text + badge id for the top level). Propose a concrete JSON shape and explain it before building — including one full worked example question with all `answers` fields — rather than assuming a structure.

## Explicitly out of scope for this phase

- No user accounts / login
- No server-side persistence — `localStorage` only (or an in-memory variable if working as an artifact)
- No domains beyond gross motor skills
- No "teacher/caregiver" screen or PDF export — later phase

## Visual style — two separate stages, do not mix them

**Stage 1 (MVP, build now):** flat, clean UI — pleasant for children but not overly childish. Warm, non-neon colors, no animations or illustrated backgrounds. No final logo needed; a text placeholder "Afternoon" is fine. Goal: validate that the content and mechanics work, not visual polish.

**Stage 2 (after MVP is validated — do not start until explicitly approved, but structure the code so it's easy to add later):** Duolingo-inspired visual upgrade — an illustrated world map (forest, city, etc.) with a winding path, not a flat screen or a simple hand-drawn SVG (already tried that, quality was too low). When this stage starts, use these specific real resources rather than generic "something Duolingo-style" reproductions:
- **https://github.com/sanidhyy/duolingo-clone** — full open-source Duolingo clone (React/Next.js) including the actual winding-path component and level buttons. Study its component/CSS structure and adapt it to Afternoon's own style (do not copy commercially, learn from and rework it).
- **https://kenney.nl/assets/map-pack** — 180 free assets (CC0, commercial use OK) for world maps/level paths: terrain, roads, characters, level markers.
- **https://kenney.nl/assets/nature-kit** — 330 free nature assets (trees, plants) for building the actual "Forest of Jumps".
- **Animations**: Lottie (lightweight JSON animation library, lottiefiles.com has a large library of free/cheap ready-made animations) for level-complete / badge-earned / world-transition moments.

### Stage 2 execution order — one step at a time

When Stage 2 is approved, do not attempt it as one big task. Do these steps sequentially, pausing for confirmation between each before moving to the next:

1. Clone `https://github.com/sanidhyy/duolingo-clone` (outside this repo, e.g. into a scratch/reference location) and study how its winding-path component is built — don't build anything yet, just report back the structure/approach.
2. Download the Kenney **Map Pack** and **Nature Kit** assets (links above) and get them into the project's asset folder.
3. Build our own version of the "Forest of Jumps" (יער הקפיצות) world-map screen, reusing the color palette already defined in the project's `styles.css` (once it exists from Stage 1) rather than introducing a new palette.

Do not skip ahead to step 3 without doing 1 and 2 first, and do not bundle multiple steps into a single response.

## Workflow expectation for the initial build

Before writing the full app: propose a file structure (`index.html` + `content.json` + possibly a separate JS file), show a short example `content.json` with one fully-fleshed-out question, and get explicit approval before building the remaining screens.
