# AI Agents

Interactive, step-by-step visual lessons for **CMU 11-768 AI Agents**, built from my course notes.

Each lesson is an animated isometric diagram with a step-by-step explanation: messages play one at a time with captions (and optional voice), metrics update as you go, and every step links to the matching section of the full notes. Lessons end with an 8-question quiz.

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
| `reader.js` | In-site notes reader (a small markdown renderer) |
| `lessons/*.js` | One file per lecture or topic: scene, steps, captions, quiz |
| `notes/` | Copy of the course notes and concept-map images, plus `manifest.js` |
| `PLAN.md` | Lesson format, how lessons are written, and the roadmap |

## Status

Done (36 lessons, 543 steps, 288 quiz questions):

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

All planned batches are done; see `PLAN.md`.
