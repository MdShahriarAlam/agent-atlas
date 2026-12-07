# AI Agents

Interactive, step-by-step visual lessons for **CMU 11-768 AI Agents**, built from my course notes.

Each lesson is an animated isometric diagram with a step-by-step explanation: messages play one at a time with captions (and optional voice), metrics update as you go, and every step links to the matching section of the full notes. Lessons end with an 8-question quiz.

## Study features

- **Live calculators and simulations** inside 52 lesson steps: pass@k vs pass^k, verifier caps, alert precision, reliable time horizons, GRPO advantages, PPO clipping, KV-cache memory, BM25, error bars, cost per deliverable, Wilson bounds and more; plus a Number Search rollout sampler, a token-mask explorer, a DFS/BFS/best-first frontier and a what-if panel for safety defenses.
- **Review**: missed quiz questions come back after 1, 3, 7, 21 and 60 days (`#/review`).
- **Flashcards** from every glossary term and key idea (`#/flash`), a **final exam** across the course or a path (`#/exam`), and an **explain-it-back** prompt after each quiz.
- **Learning paths** (`#/paths`) and a **concept map** of lessons linked by shared terms (`#/map`).
- **Text view** of any lesson, printable as PDF (`#/text/l08`), cross-lesson links, and search over lesson steps and glossary terms.
- **My notes** per step, exportable as Markdown (`#/notes`); **progress export and import** as a file (`#/progress`); shareable quiz-result links.
- **Offline**: a service worker caches what you open; the notes can be saved for offline from Progress. **Keyboard help** with `?`.
- Quiz options are shown in a fixed, per-question shuffled order, so the right answer isn't always in the same slot.

Everything is saved in the browser's local storage; there are no accounts and no server.

## Run it

It's a static site with no build step and no dependencies. Serve the folder with any static server:

```
npx http-server -p 5173 -c-1
```

Then open http://localhost:5173. (Opening `index.html` directly won't load the notes reader, because browsers block `fetch` from `file://`.)

## Deploy

The site is hosted on Vercel as the `ai-agents` project and is live at https://agent-atlas-red.vercel.app. Deploy the current folder to production with:

```
vercel deploy --prod --project ai-agents
```

`.vercelignore` keeps local tool state (`.claude/`, `.impeccable/`) and `archive/` out of the upload.

## Layout

| Path | What it is |
| --- | --- |
| `index.html`, `styles.css` | Page shell and the paper theme |
| `app.js` | Routing, isometric renderer, animation timeline, quiz, glossary, autoplay and voice |
| `calc.js` | Live calculators, simulations and what-if panels, and which lesson steps show them |
| `features.js` | Study pages (review, flashcards, exam, paths, map, text view, notes, progress), cross-lesson links, keyboard help |
| `sw.js`, `manifest.webmanifest`, `icon.svg` | Offline support and install metadata |
| `scripts/check-lessons.js` | Validates every lesson (run `node scripts/check-lessons.js`; also runs in GitHub Actions) |
| `reader.js` | In-site notes reader (a small markdown renderer) |
| `lessons/*.js` | One file per lecture or topic: scene, steps, captions, quiz |
| `notes/` | Copy of the course notes and concept-map images, plus `manifest.js` |
| `PLAN.md` | Lesson format, how lessons are written, and the roadmap |

## Status

Done (37 lessons, 558 steps, 296 quiz questions):

- L01 What Are Agents? · T01 The Agent Loop & Harness Design
- L02 Tool Use · T02 Tools at Scale & Under Attack
- L03 Long-Context Agents · T03 Context Engineering in Production
- L04 Memory and Skills · T04 Memory Systems: Write, Read, Defend
- L05 Planning and Task Decomposition · T05 Multi-Agent Systems and Search
- L06 Coding Agents · T06 Coding Agents in the Real World
- L07 Computer Use Agents · T07 Seeing, Clicking and Staying Safe
- L08 SFT for Agents · T10 Building an Agent SFT Pipeline
- L09 RL Foundations · T11 Keeping Policy Gradients Honest
- L11 Advanced RL · T12 Rewards, Verifiers and Reward Hacking
- L12 RL Systems
- L10 Deep Research Agents · T08 Retrieval, Citations and Budgets
- L20 Search over Trajectories · L21 Search and Planning · T09 Measuring Agents Honestly
- L13 Agent Safety · T14 Controls That Don't Trust the Model
- L14 OpenHands
- L15 Orchestration and Monitoring · T13 Durable Workflows and Fleet Monitoring
- L17 AI Agents for Human Work · L18 Multi-agent Systems · L19 Human-AI Collaboration · L22 How to Trust Your AI Agents · T15 The Arithmetic of Working With Agents
- T16 Spending Compute at Test Time

All planned batches are done; see `PLAN.md`.
