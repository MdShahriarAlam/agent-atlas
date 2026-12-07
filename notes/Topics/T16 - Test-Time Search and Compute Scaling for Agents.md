---
tags: [cmu-ai-agents, ai-llms, topic-deep-dive, agents, test-time-compute, search, evaluation]
aliases: ["CMU T16", "Test-Time Search and Compute Scaling for Agents"]
source: "CMU 11-768 AI Agents, Fall 2026 — lecture slides and cited papers"
---

# Topic 16 · Test-Time Search and Compute Scaling for Agents

[[T15 - Human-Agent Interaction and Agents for Real-World Work|← T15]] · [[CMU 11-768 AI Agents - Course Index|Course index]]

> [!abstract] CMU 11-768 AI Agents (Fall 2026) · Topic deep dive
> **Draws on:** [[L05 - Planning and Task Decomposition]], [[L06 - Coding Agents]], [[L09 - RL Foundations]], [[L11 - Advanced RL]], [[L18 - Multi-agent Systems]], [[L20 - Search over Trajectories]], [[L21 - Search and Planning]], [[L22 - How to Trust Your AI Agents]]
> **Source:** course lecture slides plus the papers listed in References.

Deep dive · draws on lectures L5, L6, L9, L11, L18, L20, L21, L22 · 11-768 AI Agents, Fall 2026

## Overview

Test-time search is the practice of spending extra inference compute on one task, by generating, scoring, revising or splitting candidate solutions, so that a fixed model returns better answers than a single run would. It matters because it is the cheapest lever most agent builders have: no training, no new data, only more calls, and the gains are large when the conditions are right (SWE-bench Verified from 70.9% to 77.6% for Claude-4.5-Opus in Kim et al., 2026; Game of 24 from 9.0% to 74% with Tree of Thoughts). It also fails quietly when the conditions are wrong: accuracy plateaus, costs grow linearly, and an agent that branches over real actions can place the same order twice.

**Why it matters for real agents.** Every agent harness already makes allocation decisions, often implicitly: how many rollouts to run, whether to retry after a failed test, how long to let the model think, whether to fork subagents. This sheet treats all of them as one budget, measured in samples × depth × verification calls × wall-clock time, and asks where the next unit of that budget buys the most accuracy. The answer depends on three measurable quantities: how often the generator can reach a correct answer (coverage), how well the system can recognize it (selection), and how cheaply partial work can be scored, undone or split.

**Key questions this sheet answers.**

- What are the five ways to spend test-time compute (breadth, depth, tree search, simulation, decomposition), and what does each one cost in tokens, calls and latency?
- Why does pass@k (coverage) keep rising with samples while selected accuracy plateaus, and what sets the plateau?
- When does an imperfect verifier make more samples worthless, and why does precision matter more than recall?
- When does search over partial states beat sampling whole attempts, and when does it degrade into expensive best-of-N?
- What changes when the search runs in a real environment with state-changing actions, and how do world models and snapshots help?
- How do parallel subtasks speed up an agent, and why is the speed-up capped by the critical path plus coordination?
- How should a fixed budget be split by task difficulty (Snell et al., 2024; Brown et al., 2024), and how do you diagnose where the next 10× should go?
- How does test-time search feed back into training (Expert Iteration, rejection-sampling fine-tuning, diversity-aware RL, harness search)?

**Which lectures cover it, and from what angle.**

- **L20 (Fried, "Search over Trajectories")** is the core: repeated sampling, pass@k, coverage levers, verifiers, best-of-N, self-consistency as minimum Bayes risk, execution consensus, the imperfect-verifier ceiling, refinement and its limits, Parallel-Distill-Refine (PDR), Recursive Self-Aggregation (RSA), trajectory summaries with Recursive Tournament Voting (RTV), and harness search (Meta-Harness, WHALE).
- **L21 (Koh, "Search and Planning")** moves from whole attempts to partial states: frontiers, Monte Carlo tree search (MCTS) with PUCT, Expert Iteration and AlphaGo Zero, Tree and Graph of Thoughts, Stream of Search, DeepSeek-Prover, LATS, web tree search with reset-and-replay, world models (RAP, WebDreamer, CWM) and decomposition (RLM, RAO, LLMCompiler, MACU, CAID).
- **L5 (planning)** supplies explicit plans, replanning budgets and the "thinking versus acting" result: at matched tokens, taking more environment steps beat both longer reasoning and per-step best-of-N.
- **L6 (coding agents)** supplies tests as verifiers, the Codex reranking gap and SWE-Gym's learned verifier.
- **L9 and L11 (RL)** supply the training side: pass@1 versus pass@k, sharpening and diversity collapse, and rejection sampling as policy improvement.
- **L18 (multi-agent systems)** supplies debate and team@k versus pass@k at equal compute.
- **L22 (Narasimhan)** supplies pass^k reliability and the warning that verification, not generation, becomes the bottleneck once generation is cheap.

**Prerequisites.** The agent loop and harness (T1), basic probability (independent trials, binomial and geometric series, Bayes' rule), and the vocabulary of policy, value and reward (T11). Familiarity with verifiers (T12) and evaluation metrics (T9) helps but is not required; the needed parts are restated here.

**Suggested reading path.** Read Core concepts 1–3 first: they set up the budget, coverage and selection, which everything else depends on. Then read Mechanics M1–M3 and run the Hands-on program, which shows the coverage–selection gap and the value of a good partial-state scorer at equal compute. Next read Core concepts 4–7 for depth, tree search, simulation and decomposition, with Mechanics M4–M5. Finish with Core concepts 8–9 (allocation and the training loop) and the "next 10×" walkthrough. For depth on neighbouring material, go to T5 (search as planning, Core concepts 16–18), T9 (pass@k and pass^k estimation), T12 (verifier design), T7 (web tree search) and T11 (Expert Iteration).

## Concept map

![[cmu-ai-agents-T16-concept-map.png]]
*Concept map: Test-time search · one budget, five strategies, their limits, and how results are judged and reused*

Read from the top: the budget fans out into five strategies, each strategy runs into the limit drawn below it, all of them end in a returned answer judged against pass@k, and logged runs loop back to improve the policy and verifier.

## Core concepts

All test-time search methods spend one budget on two jobs: making a correct candidate exist (coverage) and making the system return it (selection). The nine subsections below build from that split. Subsections 1–3 set up the budget, coverage and selection; 4–7 cover the four structured ways to spend compute beyond plain sampling; 8 asks how to allocate; 9 shows how search feeds training.

### 1. One budget, five ways to spend it

**Test-time compute** is any computation spent on a task after training is finished: extra tokens, extra model calls, extra tool calls and extra wall-clock time. A **trajectory** is one complete agent run: the sequence of reasoning text, tool calls and observations from the task statement to a final output, such as a patch, an answer or a final browser state. **Test-time search** is any procedure that produces more than one candidate trajectory (or partial trajectory) and uses some signal to choose, improve or combine them.

It helps to write the budget as a product of four resources, because each method spends a different mix:

- **Samples** (breadth): how many independent attempts or children are generated.
- **Depth**: how many sequential rounds of revision or how many levels of a tree are explored.
- **Verification calls**: how many times a verifier, judge, value function or test suite is run.
- **Wall-clock time**: how long the user waits, which is set by the longest chain of calls that must run one after another (the *critical path*), not by total work.

Tokens and dollars follow from the first three. Latency follows from the structure: parallel calls add cost but little latency; sequential calls add both.

There are five ways to spend the budget. L20 covers the first two and the selection step; L21 covers the last three.

| Strategy | What one unit of compute buys | What it needs | Main cost | Lecture examples |
| --- | --- | --- | --- | --- |
| Breadth (repeated sampling) | Another independent attempt from the start state | A fresh, isolated environment per attempt; a selector at the end | Parallel calls; selector errors grow with N | Best-of-N, self-consistency, AlphaCode, SWE-Gym verifier |
| Depth (refinement) | A revised attempt that uses feedback from the previous one | A feedback signal better than chance | Sequential latency; self-feedback can break correct answers | Reflexion, Self-Debugging, Self-Refine, PDR, RSA |
| Tree search | Expansion of the most promising *partial* state | A scorer for unfinished work; cheap backtracking | Value calls; reset-and-replay time; side effects | ToT, MCTS, LATS, DeepSeek-Prover, Koh et al. web search |
| Simulation (world model) | A predicted next state without acting | A model of how actions change the world | Prediction error that compounds with horizon | RAP, WebDreamer, CWM, WorldCoder |
| Decomposition | Work on a different *subtask*, often in parallel | A task graph and an integration step | Coordination time; every subtask must succeed | RLM, RAO, LLMCompiler, MACU, CAID |

L20 draws the first two as a grid that grows across its slides: rows are parallel attempts (breadth), columns are rounds (depth), arrows along a row carry "prior work + feedback", crossing arrows are "sharing across attempts", and a final box checks and selects. L21's slide 2 then extends the line: "full attempts → partial solutions → structured search". Tree search, simulation and decomposition are what "structured" adds.

A useful way to see the five strategies is by the logical shape of success. Breadth is an **OR**: any one success among k attempts suffices, if it can be found. Decomposition is an **AND**: every required subtask must succeed. Depth and tree search are **sequences**: later work builds on earlier work, so an early error either gets corrected (if the signal is good) or compounds (if it is not). With per-unit success 0.9 and three units, OR gives 1 − 0.1³ = 0.999 and AND gives 0.9³ = 0.729. That single contrast explains why breadth needs a selector and decomposition needs a check at every boundary.

*Common misconception:* "test-time compute" means "longer chain of thought". Longer reasoning in one sample is only one way to spend depth. L5's Test-Time Interaction result (Shen et al., NeurIPS 2025) matched tokens across three methods on web tasks: per-step budget forcing (longer thinking per step) peaked near 0.265 success, per-step best-of-N reached about 0.25, and interaction scaling (more environment steps) peaked near 0.285 at fewer tokens. For agents, acting to gather information is often the best use of a token.

### 2. Coverage: what the generator can reach

**Coverage** is the fraction of tasks for which at least one generated candidate is correct. Its standard measure is **pass@k**, the probability that at least one of k attempts succeeds. If one attempt succeeds with probability p and attempts are independent, pass@k = 1 − (1 − p)^k. L20's slide 6 states the key interpretation: pass@k is the success rate you would get with an *oracle* that can perfectly tell correct from incorrect candidates. It measures the generator's reach, not the system's accuracy.

A numeric feel: at p = 0.10, pass@5 = 41%, pass@20 = 88% and pass@50 = 99.5%. At p = 0.01 the same k values give 4.9%, 18% and 39%. Coverage rises fast when p is moderate and slowly when p is small, because every attempt is nearly always a failure.

**Benchmark coverage is an average over heterogeneous tasks.** On a real benchmark each task i has its own p\_i. Benchmark pass@k is the mean of 1 − (1 − p\_i)^k, which plateaus at the fraction of tasks with p\_i > 0. Tasks the model can never solve stay unsolved at any k. Beyond the lecture: Brown et al. (2024, "Large Language Monkeys") found that coverage keeps rising over four orders of magnitude of samples and is well fit by an *exponentiated power law*, coverage ≈ exp(a·k^b) with a < 0 and b < 0. On SWE-bench Lite, DeepSeek-Coder-V2-Instruct went from 15.9% with one sample to 56% with 250 samples, above the then single-sample state of the art of 43%.

**Correlation shrinks effective k.** The independence assumption is the main thing that fails in practice. If a model has a blind spot, every sample shares it. L18's arithmetic makes this concrete: with p = 0.67 per agent, majority-of-3 over independent answers would give 3p² − 2p³ ≈ 74.5%, but Du et al.'s measured majority was 69.0%. The gap means the samples were far from independent.

**Coverage levers.** L20's slide 7 lists five ways to make samples differ, cheapest first:

1. Sample more (raise k). Simple, parallel, and limited by correlation.
2. Raise temperature. In Codex (Chen et al., 2021) about 0.2 was best for pass@1 and about 0.8 for pass@100. Reasoning models are often served at fixed temperature, so the slide marks this "less applicable for reasoning models".
3. Ask for several responses in one pass (Verbalized Sampling, Zhang et al., 2025): 1.6–2.1× more diversity in creative writing, but "less applicable for agents", which cannot run five trajectories inside one response.
4. Diverse prompts (mode-conditioning, Wu et al., 2025): split the budget across distinct solution modes; a 4× efficiency gain for Qwen2.5-7B on OpenThoughts.
5. Train for diversity: Rewarding the Unlikely (He, Fried and Welleck, 2025), Differential Smoothing (up to 6.7% on AIME24) and MaxRL (up to 20× better test-time scaling efficiency than GRPO).

For agents, a sixth lever is **environment diversity**: different tool orderings, different starting files, different search queries. Small early differences compound over a long trajectory, which is why repeated agent runs diverge far more than repeated short answers (L20, slide 3).

**Training can destroy coverage.** L9 and L11 explain the tension. Reinforcement learning on a 0/1 reward maximizes expected reward, which equals pass@1. Yue et al. (2025) found that RL with verifiable rewards raises pass@1 but can *lower* pass@k at large k compared with the base model: the policy concentrates on its favourite solutions and stops sampling rare correct ones. L11's practical warning: falling entropy with rising pass@1 and flat pass@k means the model is sharpening, not learning new strategies. A model trained this way is a better single-shot agent and a worse generator for search. Section 9 returns to this.

*Common misconception:* "pass@k is an accuracy metric." It is a ceiling. A system that samples k candidates and returns one is only as good as its selector, and Section 3 shows how far below the ceiling a real selector can sit.

### 3. Selection: turning coverage into accuracy

**Selection** is the step that picks one candidate to return. **Selected accuracy** (selected@k) is the probability that the returned candidate is correct. The difference pass@k − selected@k is the *selector's debt*: correct answers that were generated and thrown away. L20's slide 8 shows the debt in two classic plots. In Codex on HumanEval, the oracle curve climbs to about 0.74 at k = 100, while ranking by mean token log-probability reaches only about 0.35 and random choice stays near 0.2. In Large Language Monkeys on MATH, coverage reaches about 0.98, while majority vote plateaus near 0.41 (Llama-3-8B) and 0.57–0.58 (70B), and best-of-N with a reward model peaks around 0.35 and then *declines* to about 0.31 for 8B.

**Two families of selection signal** (L20, slide 10). *Ground-truth checks* run an exact test: a proof checker such as Lean, or the hidden reference tests of a coding task. They are reliable but rarely available at test time, because nobody has written the tests for a new GitHub issue. *Predicted correctness* is always available but noisy: model-written tests, a reward model or LLM judge, or agreement with other samples. T12 covers how to build and audit these signals; this sheet cares about how their errors limit search.

| Selector | Signal | Works when | Fails when |
| --- | --- | --- | --- |
| Best-of-N with a reward model | One score per candidate; return the argmax | Answers are free-form (patches, essays) and the scorer is calibrated | The scorer has exploitable flaws; more N finds more outliers it overrates |
| Self-consistency (majority vote) | Count identical final answers | Answers are short and comparable (numbers, letters) | The model is consistently wrong; answers are free-form |
| Execution consensus | Group programs by their outputs on shared inputs | Code can be run on generated inputs | Inputs miss the distinguishing case; all candidates share a bug |
| First-accepted with a verifier | Stop at the first candidate a checker accepts | The checker has a low false-positive rate | False positives end the search early on a wrong answer |
| Tournament of summaries (RTV) | Pairwise or small-group LLM judgments, repeated V times | Candidates are long trajectories that must be compressed | The summary drops the decisive detail; votes share blind spots |

**Self-consistency is minimum Bayes risk decoding.** Wang et al. (2022/2023) sample several reasoning paths and return the most common final answer. Welleck et al.'s survey (2024), cited in L20, frames this as minimum Bayes risk (MBR) decoding with a 0–1 loss: summing the model's probability over all reasoning paths that reach answer a gives the marginal p(a | x), and the vote count is a Monte Carlo estimate of it. The intuition is that wrong reasoning scatters across many answers while correct reasoning converges. Mechanics M3 derives when that intuition holds: majority vote converges to the right answer only if the correct answer is the single most likely one.

**Execution consensus** applies the same idea to code, whose text rarely matches exactly. L20's slide 14 asks for the sum of even numbers up to n = 12: two candidates return 42 and one returns 30, so the 42 group wins. MBR-Exec (Shi et al., 2022) defines the loss by agreement on test inputs; AlphaCode (Li et al., 2022) filters millions of samples with example tests, clusters survivors by behaviour on model-generated inputs and submits from the largest clusters. The inputs need no expected outputs: agreement is the signal.

**Learned outcome verifiers for agents.** SWE-Gym (Pan et al., 2024/2025; L6 and L20) trains a verifier on complete OpenHands runs labelled resolved or not by each task's tests, then returns the run with the highest predicted probability of success. On SWE-bench Verified, one greedy rollout scores about 20.6%; with temperature 0.5 and the verifier, about 26% at 4 rollouts, 29% at 8 and 32% at 16, roughly 3 points per doubling with no plateau yet. L6's slide 26 shows the same gap on Codex-S: mean-log-probability reranking of 100 samples reaches about 0.45 against an oracle pass@100 of about 0.79.

**The imperfect-verifier ceiling.** L20's slide 15 makes the plateau exact. Let p be the chance a sample is correct, q the verifier's true-positive rate (it accepts a correct answer) and r its false-positive rate (it accepts a wrong one). The policy returns the first accepted answer, or the last one if none is accepted. As k grows, selected accuracy rises to the verifier's *precision*:

$$
P_\infty = \frac{pq}{pq + (1-p)r}
$$

Here P\_∞ is the limit of selected accuracy, pq is the chance an attempt is correct and accepted, and (1 − p)r the chance it is wrong and accepted. Mechanics M2 derives the finite-k formula. With L20's setting (p = 0.25, q = 0.95, r = 0.10) the limit is 76.0% while oracle coverage goes to 100%. With no signal (q = r) the limit is p: sampling buys nothing. At p = 0.05 with the same verifier the limit falls to 33%. Hard tasks, where search is most needed, are where a fixed false-positive rate hurts most.

Two consequences follow. First, **precision beats recall**: in L20's own walkthrough, dropping q from 0.95 to 0.80 costs 3.3 points of limit, while doubling r from 0.10 to 0.20 costs 14.7. A false negative costs one more attempt; a false positive ends the search with a wrong answer. Second, **more samples can hurt best-of-N**: an argmax over N scores increasingly picks the candidate the scorer overrates most, which is reward over-optimization at test time (the bending curves on slide 8). Stroebl, Kapoor and Narayanan (2024, "Inference Scaling fLaws") show the same ceiling for code benchmarks with weak tests, and that a weaker model cannot match a stronger single attempt by resampling however large k is.

**Verifier errors are correlated with generator errors.** The slide 15 model assumes the verifier's mistakes are independent of the sample. In practice a reward model tends to like the same wrong answers the generator likes, because both learned from similar data. A useful discipline is to measure q and r *on the generator's own outputs, at the k and difficulty you will deploy at* (T12, open problem 16).

**Coverage, reliability and selection are three different numbers.** L22 adds a fourth metric. **pass^k** (from τ-bench, Yao et al., 2024) is the probability that *all* k independent attempts succeed, p^k for one task. For p = 0.6, pass@8 ≈ 99.9% while pass^8 ≈ 1.7%. L22's slide 18 shows two agents with the same \~60% pass@1: Agent A solves the same 5 of 8 tasks every time (pass^8 = 62.5%), Agent B scatters its successes (pass^8 = 0%). A search-and-select system prefers B, whose scattered successes give coverage; an unattended deployment needs A. Log pass@1, pass@k, selected@k and pass^k from the same runs (T9, M4).

**Verification becomes the bottleneck.** L22's slide 15 sketches human time to generate versus time to verify against task length: generation stays nearly flat, verification rises steeply and crosses it early. "Checking used to be much cheaper than doing. For long tasks, that gap is closing." For search, this means that cheap generation makes the selector, not the sampler, the scarce resource. L22's answer for humans (route only uncertain, high-stakes steps to reviewers) is also the right answer for automated search: spend verification where the selector is least sure.

*Common misconception:* "a reward model that is 90% accurate gives a 90% accurate system." Accuracy on a balanced test set says little about precision on the deployed generator's outputs. If 95% of samples are wrong, even r = 0.05 lets through as many wrong answers as there are correct ones.

### 4. Depth: refinement, sharing and aggregation

**Refinement** spends compute sequentially: each round revises a candidate using feedback on the previous one. In L20's grid it is a chain A0 → A1 → A2 labelled "prior work + feedback". Rounds cost latency because they cannot run in parallel, but separate chains can. The gain over breadth is that later attempts can use what earlier ones learned; the risk is that a bad signal makes them worse.

**Three classic loops.** *Reflexion* (Shinn et al., NeurIPS 2023) runs attempt → evaluator → verbal reflection → retry, storing the reflection as text memory with no weight change. In L20's HotpotQA-style example, attempt 1 answers "Battle of White Plains"; the reflection notes the question asked for a *series* of battles; attempt 2 answers "The New York and New Jersey campaign", which is correct. *Self-Debugging* (Chen et al., 2023) runs code, reads execution results and explains its own code line by line before fixing it. *Self-Refine* (Madaan et al., 2023) uses one model to generate, critique and refine, with no external signal at all.

**Refinement is only as good as its feedback.** L20's slide 19 sorts feedback into ground truth (proof-checker errors, reference test results) and predicted (model-written tests, an LLM judge, the agent itself, similarity to other candidates). Huang et al. (2023/2024) asked GPT-3.5 to review its own answers without oracle labels. On GSM8K, 7.6% of answers went from incorrect to correct and 8.8% from correct to incorrect, a small net loss. On CommonSenseQA, 39.8% flipped from correct to incorrect and only 5.8% the other way. L20 also warns that many early self-correction gains came from prompts that stopped refining once the answer was correct, which secretly used the oracle.

The pattern is consistent with L18's debate table (Du et al., ICML 2024): single-agent reflection *lowered* grade-school math accuracy from 77.0% to 75.0%, while debate between agents raised it to 85.0%. Self-critique preserves the original blind spot because the same model that made the error judges it.

| Feedback source | Reliability | Typical use |
| --- | --- | --- |
| Compiler, test suite, proof checker | High; false negatives possible if tests are incomplete | Self-Debugging, DeepSeek-Prover's truncate-and-resume |
| Environment observation (page content, tool error) | High for what it shows; silent about what it does not | Reflexion, interaction scaling, MACU replanning |
| Other candidates (agreement, disagreement) | Medium; correlated samples agree on errors | PDR, RSA, debate |
| Trained verifier or LLM judge | Medium to low; biased toward fluent outputs | Best-of-N, RTV, Reflexion's evaluator |
| The same model's self-critique | Low; can flip right to wrong | Self-Refine (use only with an external check) |

**Sharing across attempts.** The crossing arrows in L20's grid let each next-round attempt see several earlier ones. *Parallel-Distill-Refine* (PDR; Madaan et al., 2025) runs three steps per round: generate several diverse drafts in parallel, distill them into a bounded textual workspace (what was tried, what agrees, what conflicts), and condition every next-round attempt on that workspace. Because the workspace has a fixed size, per-call context depends on the degree of parallelism, not on total tokens generated. Sequential refinement is the special case with one draft per round. The paper reports PDR beating long chain of thought at matched sequential budget, by up to about +11% on AIME 2024 and +9% on AIME 2025. *Recursive Self-Aggregation* (RSA; Venkatraman et al., 2025) keeps a population of reasoning chains and repeatedly asks the model to merge small subsets into improved chains, like recombination in an evolutionary algorithm; Qwen3-4B-Instruct-2507 with RSA competes with much larger reasoning models on AIME-25, HMMT-25 and LiveCodeBench-v6.

PDR and RSA use agreement between candidates as a feedback signal without a verifier: self-consistency turned into a refinement input. They are close cousins of multi-agent debate, and inherit its weakness: sharing correlates attempts and can erase the diversity that breadth paid for.

**Agent-scale sharing: summaries and tournaments.** Agent trajectories break the short-answer methods. A SWE-bench run is tens of thousands of tokens; patches differ textually; a judge cannot read sixteen runs in one context. Kim et al. (2026, "Scaling Test-Time Compute for Agentic Coding", co-authored by Fried) change the representation. An LLM turns each trajectory into a structured summary (key discoveries, solution approach, failure modes). *Recursive Tournament Voting* (RTV) then splits N summaries into groups of G, asks a judge V times per group, advances the majority winner and repeats. In L20's figure (N = 4, G = 2, V = 8) the only correct rollout wins its first match 6–2 and then the final.

The same summaries feed the next round. On 100 SWE-bench tasks, mean rollout success before final selection went from 69.87 to 70.87 (Claude-4.5-Sonnet) when conditioned on one prior summary, to 75.06 on K random summaries, and to 78.06 on K summaries chosen by RTV; Gemini-3.1-Pro went from 72.69 to 73.75, 76.94 and 79.25. Because the metric is measured before final selection, the gain is in the rollouts themselves. Headline results with Claude-4.5-Opus: SWE-bench Verified 70.9% → 77.6% and Terminal-Bench v2.0 46.9% → 59.1%. The authors frame long-horizon test-time scaling as *representation, selection and reuse*.

**Communication versus independence.** L18 makes the comparison fair. A team of k communicating agents (team@k) uses the same compute as k independent attempts (pass@k), so pass@k is its baseline. On 25 ARC-AGI-3 games, a five-agent team beat the best of five independent agents on 18 games; on Terminal-Bench 2.0, independent pass@2 (62.36% mean) beat communicating team@2 (60.67%). Communication pays when progress is incremental and checkable (levels, tests, proof steps) and costs when outcomes are all-or-nothing. L18's phrase is *verified progress sharing*: share checked partial results, not unchecked claims.

*Common misconception:* "self-refinement is free accuracy." Without an external signal it is a coin flip that can move correct answers to wrong ones. Pair every refinement loop with a check that does not come from the same model's opinion.

### 5. Tree search over partial states

**Why go below the whole attempt.** Breadth pays for an entire failed attempt before learning it failed. If unfinished work can be scored, a search can abandon a bad branch after one step. L21's framing: a **frontier** is the set of partial solutions waiting to be expanded, and every search method is four choices: what a node is, how to expand it, how to score it, and which node to expand next. Depth-first search keeps the frontier in a stack, breadth-first search in a queue, and **best-first search** in a priority queue keyed on a value estimate. The price of all this is a **value function**: a scorer for partial states, which is harder to build than a final-answer check.

A rough count shows the payoff. Suppose a task has 8 steps and the policy is right at each step with probability 0.75, so a whole attempt succeeds with 0.75^8 ≈ 10%. Best-of-N needs about 10 whole attempts (80 step calls) to expect one success. A search with a perfect step checker can retry each step until it is right, needing on average 8 / 0.75 ≈ 11 step calls. Real value functions are noisy, so the true cost lands between these extremes; the Hands-on program measures where.

**Monte Carlo tree search (MCTS).** MCTS keeps a tree whose nodes are states and edges actions, and repeats four steps per simulation: *select* a path from the root by a rule that balances exploitation and exploration, *expand* the leaf, *evaluate* it (by a rollout to the end or by a value network), and *back up* the value along the path, updating visit counts and mean values. AlphaZero selects with **PUCT**, which adds to each child's mean value Q an exploration bonus proportional to the policy prior P and to √N(parent) / (1 + N(child)). L21's slide 98 example (c = 1, N(s) = 9) scores children A, B, C at 0.96, 0.59 and 0.70, so A is chosen; C beats B despite a smaller prior because its Q is higher and it has fewer visits. Mechanics M4 derives the rule and the backup with fresh numbers.

The prior does most of the work. L21's worked example ran MCTS on Game of 24: with exact values but a uniform prior, it needed 1,048 simulations on {1, 3, 4, 6}; with an informed prior, 4. A good prior also protects against value noise: flipping 20% or 40% of value verdicts raised the cost to only 25 and 49 simulations.

**Search over language.** *Tree of Thoughts* (ToT; Yao et al., NeurIPS 2023) separates thought generation, evaluation and traversal. On 100 hard Game of 24 puzzles with GPT-4, success was 7.3% (input–output), 4.0% (chain of thought), 9.0% (CoT self-consistency over 100 samples), 45% (ToT, breadth 1) and 74% (ToT, breadth 5); the slide warns the budgets differ. In the official code the evaluator's labels map to hand-chosen weights (impossible 0.001, likely 1, sure 20), three votes are summed and the top 5 states kept, so ToT here is a beam search with an LLM vote. *Graph of Thoughts* (Besta et al., AAAI 2024) lets a node have several parents, so partial results can be merged; on 128-number sorting it cut median error by about 62% and cost by over 31% against ToT. Both use hand-designed, task-specific search structures.

**Searching in a real environment.** In *grounded search* each expansion executes a real action and observes the true next state. DeepSeek-Prover-V1.5 (Xin et al., ICLR 2025) is the ideal case: Lean checks every proof step exactly, a failed completion is cut at the first error, generation resumes from the last checked state, and nothing outside the search changes. *LATS* (Zhou et al., ICML 2024) runs MCTS with an LLM agent as policy, an LM value, and a stored verbal reflection after failures. Koh, McAleer, Fried and Salakhutdinov (TMLR 2025) run best-first search over real browser states with a multimodal value function scoring each page from 0 to 1; with 5-step GPT-4o agents, VisualWebArena rose from 18.9% to 26.4% and WebArena from 15.0% to 19.2%.

**Backtracking is an environment operation.** The environment, not the search code, owns the state. To return to an earlier node, Koh et al. *reset and replay*: reload the start state and re-execute the stored action prefix. L21's slide 41 lists three costs: actions change the world, branches add calls and waits, and backtracking may not recover the original state. Slide 42 shows the worst case: after "submit order", the browser's back button shows the checkout form again, but the server still holds the order. A search that branches over state-changing actions multiplies side effects: if 10% of expansions are state-changing, 20 expansions trigger at least one with probability 1 − 0.9^20 ≈ 88% (L21 Example B). T7 (M12) gives the cost model for web search.

**Why MCTS has been hard for LLMs.** L21's slide 15 lists four contrasts with board games: compact state versus long history, an exact cheap simulator versus tools and side effects, enumerable moves versus generated text, and an unambiguous result versus fuzzy success. Slide 77 adds a subtler one: a Go move keeps its identity, so visit counts accumulate; a resampled thought is usually a new string, so the tree widens, no node gets enough visits, and MCTS decays into best-of-N at higher cost. DeepSeek-R1 (§4.2) lists MCTS among its unsuccessful attempts for these reasons. The slide's rule, credited to Eric Jang: "Search must improve the decision enough to justify its cost."

*Common misconception:* "MCTS won at Go, so it is the best planner for agents." It wins when actions can be revisited, transitions are cheap and exact, and outcomes are clear. Without those, a strong prior, a code checker or a search trained into the model usually buys more per call.

### 6. Simulation: world models and imagined horizons

A **world model** predicts how the environment changes in response to an action: (state, action) → predicted next state, often with a predicted reward. It turns "execute and look" into "predict and look", so a search can branch without touching the real environment. L21's slide 44 distinguishes it from a verifier: a verifier judges what already happened; a world model judges what would happen.

**Three representations** (L21, slide 54). *Natural-language consequences*: RAP (Hao et al., EMNLP 2023) uses one LLM as both agent and world model inside MCTS; WebDreamer (Gu et al.) asks an LLM to describe the page each candidate click would produce, scores the descriptions (0.4, 0.8 and 0.1 in the slide's disk-shopping example), executes only the best action, observes and replans. Main risk: plausible but incorrect futures. *Learned execution dynamics*: CWM (Meta FAIR, 2025) is a 32B model mid-trained on 5T tokens of Python execution traces and Docker trajectories to predict how code changes state. Main risk: prediction error and distribution shift. *Executable transition programs*: WorldCoder (Tang, Key and Ellis, NeurIPS 2024) and GIF-MCTS (Dainese et al., NeurIPS 2024) have the LLM write a simulator in code, which a planner can then run thousands of times at no LLM cost. Main risk: "a wrong rule becomes a fast simulator".

**Imagined horizons compound error.** WebDreamer on Online-Mind2Web with GPT-4o: a reactive agent scored 26%, one-step lookahead 37%, and two or three imagined steps 32%. Imagined links may not exist on the real page, and errors accumulate across predicted steps. If each imagined step is right with probability a, an H-step plan is fully right with probability a^H. L21's walkthrough shows that under simple assumptions a second imagined step pays only when a > 0.76. The surviving pattern is **model predictive control** (MPC): imagine a few steps, execute one real step, observe and replan.

**Model exploitation.** A planner optimizes against its model, so it actively seeks states where the model is wrong in its favour. This is the world-model version of reward hacking a learned verifier (Section 3) and the reason slide 54's rule is "evaluate whether predictions improve decisions", not whether they look realistic.

| Expansion type | Cost per expansion | Fidelity | Side effects | Best horizon |
| --- | --- | --- | --- | --- |
| Real action, reset and replay | Reset + replay prefix + action + value call (tens of seconds on the web) | Exact for what is observable | Yes, unless sandboxed | Any, if budget allows |
| Snapshot restore | Restore + action + value call | Exact, including server state if it runs in the snapshot | Contained | Any |
| LLM-imagined state | One LLM call | Plausible, unverified | None | 1–2 steps unless accuracy is measured |
| Code simulator | Microseconds after it is written | Exact on seen cases; unknown elsewhere | None | Long, if the program is validated |

*Common misconception:* "deeper lookahead is always better." The best horizon is a property of the world model's accuracy. Measure per-step accuracy before choosing it, and default to one step with replanning.

### 7. Decomposition: spending compute sideways

**Attempts versus subtasks.** L21's slide 56 contrasts L20's candidate attempts (several tries at the same task, then select) with complementary subtasks ("collect sources", "run experiments", then combine). Attempts buy coverage; subtasks buy reach on tasks too big for one context and, sometimes, speed. The new problems are what to delegate, what context to pass, how to schedule around dependencies and how to integrate results.

**Recursive delegation.** *Recursive Language Models* (RLM; Zhang, Kraska and Khattab) load an over-long prompt as a variable in a persistent REPL. The root model writes code to inspect, split and filter it, and calls models on selected snippets; those calls can be RLMs themselves. With GPT-5 as root and GPT-5-mini for subcalls, OOLONG-Pairs F1 went from 0.1 (direct GPT-5) to 43.9 (REPL only), 58.0 (depth 1) and 76.0 (depth 3). On CodeQA, Qwen3-Coder scored 66% with the REPL alone but 44% at depth 3, so depth can hurt. *Recursive Agent Optimization* (RAO; Gandhi et al., 2026; also L18) trains one shared policy to decide when to delegate, what context to pass and what to ask back: success rose from 73% to 96% on TextCraft-Synth and from 24% to 40% on DeepDive.

**Scheduling a dependency graph.** *LLMCompiler* (Kim et al., ICML 2024) has a planner emit a directed acyclic graph (DAG) of tool calls and a task-fetching unit dispatch each task as soon as its inputs exist. *MACU* (Koh, Salakhutdinov and Fried, 2026) has a manager maintain a mutable task DAG and assign ready subtasks to parallel computer-use subagents, each on its own VM; it replans as evidence arrives. L5's slide 44 shows the replanning budget mattering: MACU's success rose from 25.0% with no revisions to 27.8%, 47.2% and 58.3% with 1, 5 and 10 revisions. *CAID* (Geng and Neubig, 2026) gives each software engineer agent its own git worktree and makes merging plus integration tests an explicit manager task.

**The speed limit is the critical path.** L21's slide 74: three tasks of 4, 3 and 2 minutes take 9 minutes serially, and in parallel at best 4 minutes plus coordination. In general the **makespan** (elapsed time from start to finish) is at least the longest dependency chain plus coordination time, so the best speed-up is (total work) / (critical path + coordination). Mechanics M5 derives the bound and adds worker limits.

The lecture's numbers fit this bound closely:

| System and benchmark | Single agent | Decomposed | What the task graph looks like |
| --- | --- | --- | --- |
| RAO, hard TextCraft-Synth | 180.0 s | 73.3 s | Wide: independent recipe branches |
| RAO, DeepDive | 13.3 s | 233.0 s | A chain: later searches need earlier findings |
| MACU (Opus 4.6 manager), Odysseys | 8.5%, 162.4 min | 34.0%, 110.3 min | Long, multi-site, separable |
| MACU (Opus 4.6 manager), Online-Mind2Web | 52.2%, 18.5 min | 55.6%, 33.6 min | Short; coordination dominates |
| CAID, Commit0-Lite (2/4/8 engineers) | lower runtime and cost than any team size | score about 59% at 4 engineers, about 50% at 8; runtime about 1,200 to 1,750 s (read off chart) | Merge conflicts grow with team size |

RAO raised accuracy on all three benchmarks but made DeepDive about 17× slower. MACU quadrupled success on Odysseys and was faster; on Online-Mind2Web it gained 3.4 points for nearly twice the time. Extra workers do not shorten a chain.

**Decomposition and search combine.** Each subtask can be searched separately, and a decomposition is itself a search choice. Graph of Thoughts is a decomposition whose nodes are LLM calls; LLMCompiler's planner is a one-shot plan that MACU turns into an iterative one. The AND structure means each subtask needs a check at its boundary, otherwise a failure in one branch silently poisons the join.

*Common misconception:* "a pool of subagents is a free speed-up." It is free only for wide task graphs with cheap coordination. Compute the ratio of critical path to total work before parallelizing; if it is above about 0.5, extra workers mostly add cost.

### 8. Allocating the budget: when search pays and where the next unit goes

**When search helps.** Across both lectures, test-time search pays when four conditions hold:

1. **Coverage headroom**: pass@k is well above pass@1, so better candidates exist to be found.
2. **A scorer better than chance** for whatever unit the search manipulates: final answers for breadth, partial states for tree search, imagined states for simulation, subtask outputs for decomposition. The scorer's precision on the generator's own errors, not its average accuracy, sets the ceiling.
3. **Recoverable states**: attempts can be isolated (fresh sandbox per rollout) and partial states restored (reset and replay, snapshots, worktrees) without side effects.
4. **A budget where several-fold more calls and wait are acceptable**, or where early stopping keeps the expected cost low.

It does not help when any one fails: when the model never produces the right answer (no coverage), when the scorer cannot tell good from bad (no selection), when branching triggers irreversible actions, or when the task is a strict chain that parallelism cannot shorten.

**L20's two diagnostic rules** (slide 30). If pass@k is low, the generator never finds the answer: add breadth or feedback conditioning. If final accuracy is much lower than pass@k, the answer is generated but not chosen: improve the selector. Both numbers must be measured before buying more of either.

**Compute-optimal allocation.** Beyond the lecture: Snell et al. (2024, "Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters") study two mechanisms, searching against a process-based verifier reward model and adaptively updating the response through sequential revisions. Which works best depends on prompt difficulty, so they allocate compute per prompt from an estimate of difficulty. This compute-optimal strategy improved efficiency by more than 4× over a best-of-N baseline. In a FLOPs-matched comparison, on problems where the small model had non-trivial success rates, test-time compute let it outperform a 14× larger model. Their qualitative pattern is a useful default: easier prompts gain most from sequential revision of a promising attempt; harder prompts gain from more parallel exploration and search.

Wu et al. (2024, "Inference Scaling Laws") reach a related conclusion from the model-size side: on MATH, Llemma-7B with their tree search outperformed Llemma-34B across inference strategies, so a smaller model plus search can sit on the cost–accuracy frontier. Brown et al. (2024) supply the breadth curve: coverage grows log-linearly over orders of magnitude, but on tasks without automatic verifiers, majority voting and reward models plateau after several hundred samples. Together they say the same thing as L20: generation scales, selection does not, so the optimal allocation shifts toward verification as budgets grow.

**A three-number diagnosis.** In practice, allocate by measuring pass@1, pass@k and selected@k on a development set, per difficulty bucket:

| Measurement pattern | Diagnosis | Spend the next unit on |
| --- | --- | --- |
| pass@1 high, pass@k barely higher | Easy tasks or no diversity | Nothing, or cheap diversity (prompts, seeds) |
| pass@k ≫ pass@1, selected@k ≈ pass@k | Selector is good; coverage is the limit | More breadth, then refinement with real feedback |
| pass@k ≫ selected@k | Selector debt | Verifier precision: execution checks, votes, better judge, tournaments |
| pass@k low even at large k | Generator cannot reach the answer | Depth with external feedback, decomposition, tools, a better model or training |
| Search gains vanish at fixed accuracy, cost grows | Plateau at verifier precision | Stop sampling; fix the verifier or use early stopping |

The Hands-on walkthrough works through a numeric version of this table.

**Searching over the harness.** L20 ends one level up. A harness is the code that controls how a model is used (L1). *Meta-Harness* (Lee et al., 2026) fixes the weights and lets a coding-agent proposer rewrite harness code, reading every earlier candidate's code, traces and scores from a filesystem; it reports +7.7 points over a state-of-the-art context-management system on online text classification with 4× fewer context tokens. Harness search spends compute once and reuses the result across many tasks, which amortizes it unlike per-task search. Its main risk is overfitting the evaluation set, so treat it like hyperparameter tuning with held-out tasks.

*Common misconception:* "compute-optimal" means one best method. It means a policy that picks the method and the budget per task, from cheap signals of difficulty and of verifier reliability.

### 9. From test-time search to training

**Search is a policy-improvement operator.** A search that uses the policy as a prior and a scorer to choose usually makes better decisions than the raw policy. Training the policy to imitate those decisions turns test-time compute into better weights, so the next search starts higher. L21 calls this "a stronger planner becomes training data". Expert Iteration (Anthony, Tian and Barber, NeurIPS 2017) names the loop: search is the slow *expert*, the network the fast *apprentice*.

**AlphaGo Zero and AlphaZero.** At each self-play position, MCTS runs and a move is sampled from the search's visit-count distribution π; the game result z is recorded at the end. One network with a policy head and a value head is trained so the value predicts z (squared error) and the policy matches π (cross-entropy). The cross-entropy equals the entropy of π plus the KL divergence from π to the network's policy, so only the KL part is learnable: the network is pulled toward the search's decisions. Mechanics M4 writes the loss.

**The same loop with a weaker expert.** For LLMs the "search" is often just best-of-N with a verifier:

- **Rejection-sampling fine-tuning** (ReST, STaR, "expert iteration" in L8 and L9): sample N attempts, keep the ones the verifier passes, fine-tune on them, repeat. With a 0/1 reward this is the REINFORCE loss restricted to successes (T11).
- **ReST-MCTS\*** (Zhang et al., NeurIPS 2024): tree search over reasoning steps; per-step values inferred from whether traces reach the known answer train a process reward model, and correct traces train the policy, alternately.
- **Stream of Search** (Gandhi et al., COLM 2024): serialize the search itself, dead ends included, as training text. A 250M model trained on 500,000 DFS/BFS traces reached 51.27% on 10,000 Game of 24 (Countdown) test problems against 25.73% for optimal-path-only training; STaR and an RL method (APA) lifted it to 55.59% and 56.52%. Searchformer (Lehnert et al.) does the same with A\* traces.
- **WHALE** (Kim et al., 2026): alternate rejection-sampling fine-tuning of the weights with Meta-Harness search over the code. On small Qwen3.5 agents it scored 48.3 / 24.8 / 29.8 on SearchQA / Math / Chess against 38.3 / 0.4 / 19.8 for harness search alone; on Math the harness could add nothing until the weights improved.
- **Verifier training from search logs**: SWE-Gym's verifier is trained on the agent's own resolved and unresolved runs, so every search run produces labelled data for the selector as well as for the policy.

**Internalized versus external search.** Long chain-of-thought reasoning models can be read as Stream of Search at scale: exploration, backtracking and verification inside one sequence, learned by RL rather than wrapped around the model. DeepSeek-R1 reported MCTS as unsuccessful for its training, while RL on long reasoning worked. External search keeps its place where a cheap exact checker exists (Lean, unit tests, game rules) or the action set is small and structured. Which one wins at equal compute for a given agent task is an open question (Open problems).

**Training choices change what search can do.** The two directions interact. RL that sharpens the policy raises pass@1 but can lower pass@k, which shrinks the coverage that future search exploits (Section 2). Diversity-aware objectives (Rewarding the Unlikely, Differential Smoothing, MaxRL) explicitly target pass@k so the model stays a good *generator* for search. MaxRL's framing makes the link explicit: with binary rewards, expected-reward RL is only a first-order approximation of maximizing the likelihood of correct rollouts, and MaxRL interpolates toward that likelihood as sampling compute grows. A model that will be deployed with k samples should arguably be trained for pass@k; a model deployed unattended should be trained and measured for pass^k.

| Loop | Expert (search) | Scorer | What is trained | Lecture |
| --- | --- | --- | --- | --- |
| AlphaZero | MCTS with PUCT | Game result, value head | Policy toward visit counts; value toward result | L21 |
| Rejection-sampling FT (ReST, STaR) | Best-of-N | Verifier or tests | Policy on accepted samples | L8, L9, L11 |
| ReST-MCTS\* | Tree search over steps | Known answers, PRM | Policy and process reward model | L21 |
| Stream of Search + STaR/APA | DFS/BFS traces, then sampling | Goal check | Policy on full search traces | L21 |
| WHALE | Harness search (Meta-Harness) | Task reward | Weights and harness, alternately | L20 |
| SWE-Gym verifier | Repeated agent rollouts | Hidden tests | The selector itself | L6, L20 |

*Common misconception:* "test-time compute and training compute are substitutes." They are complements. Search generates the improved decisions that training amortizes, and training decides whether the model remains diverse enough to search over.

## Across the lectures

The course builds test-time search in three layers: L5 and L6 introduce the ingredients (plans, feedback, tests), L20 and L21 assemble them into search, and L9, L11, L18 and L22 say what search costs, what it does to training and what deployment actually needs.

**L5 (planning): compute spent before and between actions.** L5 introduces explicit plans, replanning and the first matched-compute experiment of the course. Shen et al.'s Test-Time Interaction study compares three ways to spend extra tokens per web task: longer reasoning per step, per-step best-of-N, and more environment steps. Interaction scaling wins (about 0.285 against 0.265 and 0.25). The lesson for this topic: for agents, the environment is a source of information that no amount of internal search replaces. L5 also previews ToT, RAP and LATS and defers search to L20–L21, and its MACU slide shows replanning budget as a compute dial (25.0% → 58.3% from 0 to 10 revisions). Cuadron et al.'s overthinking result in the same lecture is the cautionary twin: more reasoning tokens predicted *fewer* resolved SWE-bench issues across models.

**L6 (coding agents): tests as the verifier that makes search work.** L6 explains why coding is where search is most mature. Execution-based checks accept different correct implementations and catch semantic errors; repositories can be cloned per attempt. The Codex-S plot gives the canonical selector gap (about 0.45 with log-probability reranking against an oracle pass@100 of about 0.79), and SWE-Gym's learned verifier gives the agentic version (about 20.6% greedy to 32% at 16 rollouts). L6 also gives the unbiased pass@k estimator and the EvalPlus warning: adding more tests reduced reported pass@k by up to 19.3–28.9%, so weak tests inflate both evaluation and selection.

**L9 and L11 (RL): search and training pull on the same distribution.** L9 frames rejection sampling (ReST) as the simplest policy-improvement loop and shows that with 0/1 rewards the RL objective is pass@1. L11 warns that RL can sharpen: pass@1 rises, entropy falls and pass@k flattens or drops (Yue et al., 2025). This is the main point of tension with L20. L20 needs a diverse generator for search; standard RL produces a confident one. L20's answer is diversity-aware training (Rewarding the Unlikely, Differential Smoothing, MaxRL), which deliberately trades a little pass@1 for coverage at large k.

**L18 (multi-agent systems): communication as search with shared state.** L18 measures what talking between attempts is worth at equal compute. Debate beat majority voting on Du et al.'s arithmetic (81.8% against 69.0%), while single-agent reflection hurt on grade-school math. Park et al.'s team@k versus pass@k comparison cut the other way on Terminal-Bench 2.0. The connection to L20 is direct: PDR and RSA are debate with a bounded digest, and RTV is a judge tournament. L18's caution, that sharing correlates attempts and that only verified progress should be shared, is the multi-agent version of L20's "refinement is only as good as its feedback".

**L20 (Fried): search over whole trajectories.** L20 is the backbone: coverage versus selection, the ceiling pq / (pq + (1 − p)r), refinement and its limits, PDR and RSA, summaries plus RTV for long agent runs, and harness search. Its organizing picture is the breadth × rounds grid with sharing and selection, and its closing rule is diagnostic: low pass@k means improve the generator; low selected accuracy relative to pass@k means improve the selector.

**L21 (Koh): search over partial states, simulated states and subtasks.** L21 starts where L20 stops and changes the unit of search. Frontiers and MCTS let a search prune early, but need a value function for unfinished work. Grounded search gets real feedback but pays for backtracking and side effects. World models remove side effects but add prediction error that compounds with horizon. Decomposition changes OR into AND and adds a speed limit set by the critical path. Its summary rule, "search must improve the decision enough to justify its cost", is the cost-side counterpart to L20's diagnostic rules.

**L22 (Narasimhan): what deployment needs from search.** L22 adds pass^k: the chance that all k runs succeed. It also argues that once generation is cheap, verification is the bottleneck. Both points press on L20's machinery. A search-and-select system is good for pass@k-style use (a human or checker picks the best attempt). An unattended agent needs pass^k, and search only helps it if the selector is reliable enough that the returned answer is consistently right.

**Where the lectures agree.**

- Generation scales more easily than selection. L6, L20 and L22 all show the gap between oracle coverage and what a practical selector or reviewer can extract.
- External signals beat self-assessment. L5 (interaction scaling), L6 (tests), L20 (Huang et al.'s pie charts) and L18 (reflection hurting) agree that feedback from the world or from independent checkers is what makes depth work.
- Cost must be reported with accuracy. L20's grid, L21's latency and side-effect cards, L18's equal-compute baselines and L22's cost-and-latency reporting all reject accuracy-only claims.

**Where they disagree, or at least pull in different directions.**

| Tension | One side | Other side | How to reconcile |
| --- | --- | --- | --- |
| Whole attempts or partial states? | L20: sample whole trajectories, select well; works with any final checker | L21: prune early with a partial-state scorer; far cheaper when one exists | Use tree search only where partial states are scorable and recoverable (proofs, structured web actions); otherwise breadth plus a good selector |
| Diversity or sharpness? | L20: train for pass@k so search has material | L9/L11: RL raises pass@1 by sharpening | Decide the deployment mode first: k-sample systems want coverage, single-shot or unattended systems want sharpness and pass^k |
| Think more or act more? | L20's PDR/RSA: more structured reasoning helps on math | L5's Test-Time Interaction: more environment steps beat more thinking on web tasks | Prefer acting when the environment holds missing information; prefer reasoning when the problem is self-contained |
| Share across attempts or keep them independent? | L20 and L18 debate: sharing improves later attempts | L18 Terminal-Bench: independent pass@2 beat team@2 | Share only checked progress, keep some attempts independent to protect diversity |
| Search externally or internalize it? | L21's grounded search and world models; L20's tournaments | L21's Stream of Search and DeepSeek-R1's failed MCTS: let the model learn to search | External search where a cheap exact checker exists; internalized search elsewhere |

Pointers for depth: T5 Core concepts 16–18 treat search as part of planning; T9 Core concept 7 and M4 cover pass@k and pass^k estimation; T12 subsections 14–15 and M13 cover verifier design at test time; T7 M12 covers web tree search costs; T11's L21 entries cover Expert Iteration.

## Mechanics

Five derivations cover the quantitative core of test-time search: coverage (M1), selection under an imperfect verifier (M2), majority voting (M3), tree-search selection and learning (M4), and a cost model that compares strategies in tokens, calls and wall-clock time (M5).

### M1. pass@k and its unbiased estimator

**Definition.** For one task with per-attempt success probability p and independent attempts, the probability that at least one of k attempts succeeds is the complement of "all k fail":

$$
\text{pass@}k = 1 - (1-p)^k
$$

For a benchmark of T tasks with success rates p\_1, …, p\_T, benchmark pass@k is the average of 1 − (1 − p\_i)^k over tasks. Average per task first; plugging the mean p into the formula overstates coverage whenever difficulty varies.

**Estimating it.** In practice p\_i is unknown. Draw n ≥ k samples for a task and count c correct ones. The naive plug-in 1 − (1 − c/n)^k is biased. The estimator from Chen et al. (2021), used in L6 and T9, is:

$$
\widehat{\text{pass@}k} = 1 - \frac{\binom{n-c}{k}}{\binom{n}{k}}
$$

Here n is the number of samples drawn, c the number that are correct, k the attempt budget being estimated (k ≤ n), and C(a, b) the number of ways to choose b items from a.

**Why it is unbiased.** Imagine choosing a k-subset of the n samples uniformly at random. The fraction of k-subsets that contain no correct sample is C(n − c, k) / C(n, k). Now take the expectation over the random samples. Any *fixed* k-subset consists of k independent draws, so the probability that it contains no correct sample is exactly (1 − p)^k. Averaging over subsets does not change an expectation, so E\[C(n − c, k) / C(n, k)\] = (1 − p)^k, and one minus it is unbiased for pass@k.

**Why the plug-in is biased.** The function x ↦ (1 − x)^k is convex, so by Jensen's inequality E\[(1 − c/n)^k\] ≥ (1 − p)^k. The plug-in therefore *underestimates* pass@k on average. Example: n = 10, c = 2, k = 5. The unbiased estimate is 1 − C(8, 5)/C(10, 5) = 1 − 56/252 = 0.778. The plug-in gives 1 − 0.8^5 = 0.672.

**Numerically stable form.** Large binomial coefficients overflow. Expand the ratio as a product:

$$
\frac{\binom{n-c}{k}}{\binom{n}{k}} = \prod_{i=n-c+1}^{n} \left(1 - \frac{k}{i}\right) \quad (\text{for } n-c \ge k;\ \text{otherwise the ratio is } 0)
$$

**pass^k by the same argument.** The chance that a random k-subset contains *only* correct samples is C(c, k) / C(n, k), which is unbiased for p^k, the per-task pass^k (L22, T9 M4).

### M2. Selected accuracy under an imperfect verifier

**Setup** (L20, slide 15). Each attempt is correct with probability p. A verifier accepts a correct attempt with probability q (true-positive rate) and a wrong attempt with probability r (false-positive rate), independently across attempts. The policy runs attempts one by one, returns the first accepted, and if none of k is accepted returns the last one.

**Per-attempt outcomes.** Correct and accepted: pq. Wrong and accepted: (1 − p)r. Correct and rejected: p(1 − q). Wrong and rejected: (1 − p)(1 − r). Let a = pq + (1 − p)r be the acceptance probability.

**Derivation.** Attempt i is returned *because it was accepted* when attempts 1 to i − 1 were rejected and attempt i was accepted; it is then correct with probability pq out of a. Summing over i:

$$
\sum_{i=1}^{k} (1-a)^{i-1}\, pq \;=\; \frac{pq}{a}\left(1-(1-a)^k\right)
$$

If all k are rejected (probability (1 − a)^k), the last attempt is returned; it is correct if it was correct-and-rejected, which given rejection has probability p(1 − q)/(1 − a). Multiplying gives (1 − a)^{k−1} p(1 − q). So:

$$
P_k = \frac{pq}{a}\left(1-(1-a)^k\right) + (1-a)^{k-1}\, p\,(1-q), \qquad a = pq + (1-p)r
$$

Here P\_k is selected accuracy with an attempt cap of k. Check k = 1: P\_1 = pq + p(1 − q) = p, as it should be. As k → ∞ both (1 − a)^k terms vanish:

$$
P_\infty = \frac{pq}{pq + (1-p)r} = P(\text{correct} \mid \text{accepted})
$$

This is the verifier's precision, and also Bayes' rule in odds form: posterior odds of correctness = prior odds p / (1 − p) × likelihood ratio q / r.

**Expected cost.** Attempt i runs only if the first i − 1 were rejected, so the expected number of attempts is the sum of (1 − a)^{i−1} for i = 1 to k, which is (1 − (1 − a)^k) / a. Early stopping makes a large cap cheap when a is large.

**Worked example (own numbers).** p = 0.20, q = 0.90, r = 0.05, so a = 0.18 + 0.04 = 0.22 and P\_∞ = 0.18 / 0.22 = 81.8%.

| k | Oracle pass@k | Selected P\_k | Expected attempts |
| --- | --- | --- | --- |
| 1 | 20.0% | 20.0% | 1.00 |
| 2 | 36.0% | 33.6% | 1.78 |
| 5 | 67.2% | 58.9% | 3.23 |
| 10 | 89.3% | 75.2% | 4.17 |
| 20 | 98.8% | 81.3% | 4.51 |
| ∞ | 100% | 81.8% | 4.55 |

**How large k needs to be.** P\_k is within about ε of its limit once (1 − a)^k ≤ ε, that is k ≥ ln ε / ln(1 − a). For ε = 0.01 and a = 0.22, k ≥ 18.5. Beyond that, extra samples buy nothing; only a better verifier (larger q / r) or a better generator (larger p) moves the plateau.

**Sensitivity.** Differentiate the limit: ∂P\_∞/∂r = −pq(1 − p) / a² and ∂P\_∞/∂q = p(1 − p)r / a². Their ratio is −q / r in magnitude: with q = 0.9 and r = 0.05, a unit of false-positive rate is worth 18 units of true-positive rate. This is the formal version of "precision beats recall".

**Caveats.** The derivation assumes verifier errors independent of which wrong answer was produced. Real verifiers are fooled more often by near-misses that resemble correct answers; the Hands-on program models that with a higher r for near-misses. The argmax policy (best-of-N with scores) has no closed form but shares the same plateau and adds over-optimization: the maximum of N noisy scores increasingly selects overrated candidates.

### M3. Majority-vote accuracy for a simple answer distribution

**Binary case.** Suppose each of N (odd) samples is independently correct with probability p, and all wrong samples give the same wrong answer. Majority vote is correct when more than N/2 samples are correct:

$$
P_{\text{maj}}(N) = \sum_{j=\lceil N/2 \rceil}^{N} \binom{N}{j} p^j (1-p)^{N-j}
$$

For N = 3 this is 3p² − 2p³: at p = 0.6 it gives 0.648. By the law of large numbers, P\_maj → 1 if p > 0.5 and → 0 if p < 0.5 (Condorcet's jury theorem).

**Several wrong answers.** Real answer distributions have one correct answer with probability π\_0 and several wrong answers with probabilities π\_1, π\_2, … that sum with π\_0 to 1. Plurality vote (most common answer, ties broken at random) converges to the correct answer as N → ∞ if and only if π\_0 is strictly the largest. The correct answer does not need a majority, only the plurality: wrong answers that scatter help.

Exact plurality accuracy from multinomial enumeration (own numbers):

| Answer distribution (correct first) | N = 1 | 3 | 5 | 9 | 15 | 31 |
| --- | --- | --- | --- | --- | --- | --- |
| 0.40, 0.20, 0.20, 0.20 (scattered errors) | 0.400 | 0.448 | 0.509 | 0.599 | 0.695 | 0.843 |
| 0.40, 0.35, 0.15, 0.10 (one popular error) | 0.400 | 0.434 | 0.478 | 0.527 | 0.568 | 0.622 |
| 0.40, 0.45, 0.15 (popular error wins) | 0.400 | 0.406 | 0.415 | 0.417 | 0.410 | 0.381 |

**Rate of convergence.** The race between the correct answer and its strongest rival decides speed. Let X\_0 and X\_1 count votes for the correct answer and the top wrong answer. A Chernoff bound on X\_1 − X\_0 gives:

$$
P(X_1 \ge X_0) \le \left(1 - \left(\sqrt{\pi_0} - \sqrt{\pi_1}\right)^2\right)^N
$$

With π\_0 = 0.40 and π\_1 = 0.20 the per-sample factor is 1 − 0.034 = 0.966, so the error shrinks quickly. With π\_1 = 0.35 the factor is 1 − 0.0017 = 0.998, so voting needs thousands of samples to settle. Self-consistency therefore helps most when errors scatter and the model's favourite answer is right, and helps least on exactly the tasks where a model has one popular misconception. This is the MBR view of L20's slide 13: voting estimates the marginal p(a | x) and returns its mode, which is correct only if the mode is correct.

### M4. MCTS with PUCT: selection, backup and the learning target

**Statistics per edge.** For every state s in the tree and legal action a, MCTS stores a visit count N(s, a), a total backed-up value W(s, a), a mean value Q(s, a) = W(s, a) / N(s, a), and a prior P(s, a) from the policy. N(s) is the sum of N(s, a) over the actions of s.

**Selection.** From the root, repeatedly choose the child that maximizes:

$$
a^* = \arg\max_a \left[ Q(s,a) + c\, P(s,a)\, \frac{\sqrt{N(s)}}{1 + N(s,a)} \right]
$$

Here c > 0 is the exploration constant. The first term exploits what search has learned; the second explores in proportion to the prior and shrinks as an edge is visited. Compared with UCT's UCB1 bonus c√(ln N(s) / N(s, a)), PUCT scales exploration by the prior and decays it as 1/(1 + N(s, a)), so it leans heavily on the policy (L21, Going deeper).

**Expansion and evaluation.** At a leaf, add its children with priors from the policy and evaluate the leaf with a value function v (AlphaZero) or a rollout (classic MCTS). For an LLM agent, "policy" is the model proposing actions and "value" is a judge, a process reward model or a test.

**Backup.** For every edge (s, a) on the selected path, update:

$$
N(s,a) \leftarrow N(s,a) + 1, \qquad W(s,a) \leftarrow W(s,a) + v, \qquad Q(s,a) \leftarrow \frac{W(s,a)}{N(s,a)}
$$

Equivalently, Q ← Q + (v − Q) / N, a running mean. (In two-player games v flips sign at each level; single-agent tasks keep one sign.)

**Worked example (own numbers).** Root with N(s) = 4, c = 1.5, so √N(s) = 2. Children: A (P = 0.5, N = 3, Q = 0.5), B (P = 0.3, N = 1, Q = 0.7), C (P = 0.2, N = 0, Q initialized to 0).

| Child | Q | Bonus 1.5 · P · 2 / (1 + N) | Score |
| --- | --- | --- | --- |
| A | 0.50 | 1.5 · 0.5 · 2 / 4 = 0.375 | 0.875 |
| B | 0.70 | 1.5 · 0.3 · 2 / 2 = 0.450 | 1.150 |
| C | 0.00 | 1.5 · 0.2 · 2 / 1 = 0.600 | 0.600 |

B is selected. Suppose its leaf evaluates to v = 0.3. Backup: N(B) = 2, Q(B) = (0.7 + 0.3) / 2 = 0.5, and N(s) = 5, √5 ≈ 2.236. New scores: A = 0.5 + 1.5 · 0.5 · 2.236 / 4 ≈ 0.919; B = 0.5 + 1.5 · 0.3 · 2.236 / 3 ≈ 0.835; C = 0 + 1.5 · 0.2 · 2.236 ≈ 0.671. Search moves to A. Note the role of C's initial Q: had it been initialized to the parent's mean value (about 0.55, a "first-play urgency" choice), C would have scored about 1.15 at the first step, tying B, and would be tried within the next simulation or two. Unvisited-node initialization is a real design decision, not a detail.

**The final decision and the learning target.** After the simulation budget is spent, AlphaZero plays the most-visited move (or samples from visit counts raised to 1/τ for temperature τ) and records the normalized visit distribution π. The network is trained on (s, π, z) with:

$$
\ell(\theta) = \left(z - v_\theta(s)\right)^2 - \sum_a \pi(a \mid s) \log p_\theta(a \mid s) + \lambda \lVert \theta \rVert^2
$$

Here z is the final outcome, v\_θ the value head, p\_θ the policy head and λ the L2 weight. The cross-entropy term equals H(π) + KL(π ‖ p\_θ). Only the KL part depends on θ, so training pulls the policy toward search. Own numbers: π = (0.5, 0.4, 0.1), p\_θ = (0.6, 0.2, 0.2): cross-entropy = 0.5 · 0.511 + 0.4 · 1.609 + 0.1 · 1.609 ≈ 1.060; H(π) ≈ 0.943; so KL ≈ 0.117 is what training can remove. With z = −1 and v\_θ = 0.2, the value loss is 1.44, so here the value head has more to learn than the policy.

**Why it decays for language.** Visit counts are useful only if the same action is proposed again. If each resampled "thought" is a new string, every edge has N = 1, the bonus term never shrinks, Q is a single noisy sample, and selection reduces to the prior plus noise. Practical LLM tree searches therefore use coarse actions (structured web actions, proof tactics) or merge equivalent nodes.

### M5. A cost model: tokens, calls and latency for five strategies

**Symbols.** A rollout has L steps. Each step costs t\_s seconds and k\_s tokens (model plus tool). A verifier, judge or value call costs t\_v seconds and k\_v tokens. W is the number of parallel workers. All formulas count model calls and tokens, and give latency as the length of the longest chain of sequential calls.

**Best-of-N (parallel, no early stop).** Calls N(L + 1); tokens N(L·k\_s + k\_v); latency ⌈N / W⌉ · L·t\_s + t\_v. With the first-accepted policy run sequentially, multiply the per-attempt cost by the expected attempts (1 − (1 − a)^N) / a from M2, and latency becomes that number times (L·t\_s + t\_v).

**Sequential refinement, R rounds.** Each round reruns some or all steps and reads the previous attempt plus feedback of h tokens. Calls about R(L + 1); tokens about R(L·k\_s + k\_v) + (R − 1)h; latency R(L·t\_s + t\_v), because rounds cannot overlap. Several independent chains (B chains × R rounds) cost B times the tokens at the same latency.

**Best-first tree search.** E expansions, branching b, mean node depth d. Each expansion generates b children (b step calls) and scores each (b value calls). To reach a node, the environment must be restored: either reset (t\_r) plus replay of d stored actions (d·t\_a, environment time only, since stored actions need no model calls) or a snapshot restore t\_snap. Calls 2bE; tokens bE(k\_s + k\_v); latency with children evaluated in parallel about E · (t\_r + d·t\_a + t\_s + t\_v) for reset-and-replay, or E · (t\_snap + t\_s + t\_v) with snapshots.

**World-model lookahead.** Replace each real child with an imagined one: one model call to predict the next state plus one value call, no environment time and no side effects, but per-step prediction accuracy a\_wm compounds as a\_wm^H over an H-step imagined horizon.

**Decomposition.** A task DAG has total work Wk = Σ t\_i and span S (the critical path: the longest chain of dependent tasks). With P workers, every schedule satisfies the lower bound, and a greedy list scheduler (dispatch any ready task to any free worker) achieves the upper bound:

$$
\max\!\left(\frac{W_k}{P},\; S\right) + T_{\text{coord}} \;\le\; T_{\text{makespan}} \;\le\; \frac{W_k}{P} + S + T_{\text{coord}}
$$

Here T\_coord is planning, dispatch, merge and integration time that lies on the critical path. The best speed-up over serial execution is Wk / (S + T\_coord), Amdahl's law in DAG form. If a single manager dispatches tasks serially with overhead o each, at least o times the number of tasks on the critical path is added, and up to o times all tasks.

**A worked comparison (own numbers).** One rollout: L = 20 steps of 3 s and 2k tokens (60 s, 40k tokens). A judge or value call: 5 s and 4k tokens. Reset 5 s, stored-action replay 1 s per action, snapshot restore 2 s. Four workers.

| Strategy (similar token budget) | Model calls | Tokens | Latency | Notes |
| --- | --- | --- | --- | --- |
| Best-of-8, parallel, judge each | 168 | 8 × 44k = 352k | 2 waves × 60 s + 5 s = 125 s | Accuracy capped by judge precision |
| Refinement, 8 rounds, 4k feedback | 168 | 352k + 7 × 4k = 380k | 8 × 65 s = 520 s | Good only with external feedback |
| Best-first tree, 30 expansions, b = 2, depth 10, reset and replay | 120 | 30 × 2 × 6k = 360k | 30 × (5 + 10 + 3 + 5) = 690 s | Needs a partial-state scorer |
| Same tree with snapshots | 120 | 360k | 30 × (2 + 3 + 5) = 300 s | Restore cost dominates the saving |
| Decomposition: plan 10 s, A (30 s) then B, C in parallel (30 s each) then D (30 s), merge 15 s | about 45 | about 100k | 10 + 30 + 30 + 30 + 15 = 115 s vs 145 s serial | Span 90 s of 120 s work: only 1.26× |

The table makes L20's and L21's trade-offs concrete. Breadth is cheap in latency and expensive in selection. Refinement and tree search are sequential and therefore slow unless states can be restored quickly. Decomposition is the only strategy that can cut latency below a single rollout, but only by as much as the task graph is wide. For T5's version of these counts (PDR and RTV call budgets), see T5 M9; for web search with reset and replay, T7 M12.

## Hands-on

Two worked examples: a runnable simulation that compares four strategies at equal compute, and a numeric walkthrough that decides where the next 10× of compute should go.

### Example 1 (runnable): best-of-N, refinement and tree search at equal budget

The program below puts four strategies on the same toy task and the same budget, counted in model calls. Each task is a chain of D = 8 decisions with one correct action out of 4 at each step. The policy is right at each step with probability ps, drawn per task between 0.55 and 0.95, so a whole attempt succeeds with ps^8 (from under 1% to about 66%). Three stub functions stand in for real model calls of the form call\_llm(messages) -> str: call\_policy proposes one step, call\_verifier judges a finished trajectory, and call\_value scores a partial one. The verifier accepts correct trajectories 90% of the time, near-misses with one wrong step 25% of the time and worse ones 5% of the time, because real verifiers are fooled most by answers that look almost right.

The strategies are: best-of-N with the first-accepted policy (M2); sequential refinement in which a critic points at the first real error 60% of the time and at a random step otherwise, after which the suffix is regenerated; and best-first search over prefixes with a value function whose noise has standard deviation 0.15 (informative) or 0.60 (barely informative). The oracle row is pass@N for the number of whole samples the budget could buy. Standard library only; it runs in under a second.

```python
"""Equal-compute comparison of test-time strategies on a toy multi-step task.

Task: an agent must make D = 8 decisions; each step has one correct action out
of A = 4. A stubbed policy (call_policy) picks the correct action with
probability ps (ps varies by task, so some tasks are easy and some hard).
Budget unit: one model call = one generated step, one verifier call,
one critic call or one value-function call. No real LLM is used; every
"call" is a seeded random draw, so the program runs in a few seconds.
"""
import heapq, random, statistics

D, A = 8, 4
Q_ACC, R_NEAR, R_FAR = 0.90, 0.25, 0.05     # verifier: accept-correct, accept near-miss, accept far-miss

def call_policy(task, rng):                  # STUB for one LLM step
    good = rng.random() < task["ps"]
    return 0 if good else rng.randint(1, A - 1)   # action 0 is the correct one

def call_verifier(traj, rng):                # STUB outcome verifier on a full trajectory
    errors = sum(a != 0 for a in traj)
    p_acc = Q_ACC if errors == 0 else (R_NEAR if errors == 1 else R_FAR)
    return rng.random() < p_acc

def call_value(prefix, sigma, rng):          # STUB noisy value of a partial state
    ok = all(a == 0 for a in prefix)
    return (0.8 if ok else 0.2) + rng.gauss(0, sigma)

class Budget:
    def __init__(self, n): self.left, self.used = n, 0
    def spend(self, n=1):
        if self.left < n: return False
        self.left -= n; self.used += n; return True

def best_of_n(task, budget, rng):
    """Sample whole trajectories; return the first one the verifier accepts, else the last."""
    last = None
    while budget.spend(D + 1):
        traj = [call_policy(task, rng) for _ in range(D)]
        last = traj
        if call_verifier(traj, rng): return traj
    return last

def refine(task, budget, rng, loc_acc=0.6):
    """One trajectory, then verify -> critique -> regenerate the suffix, until accepted."""
    if not budget.spend(D): return None
    traj = [call_policy(task, rng) for _ in range(D)]
    while budget.spend(2):                       # one verifier call + one critic call
        if call_verifier(traj, rng): return traj
        wrong = [i for i, a in enumerate(traj) if a != 0]
        if wrong and rng.random() < loc_acc: i = wrong[0]   # critic finds the first real error
        else: i = rng.randrange(D)                          # or blames a random step
        if not budget.spend(D - i): break
        traj = traj[:i] + [call_policy(task, rng) for _ in range(D - i)]
    return traj

def tree_search(task, budget, rng, sigma, b=2):
    """Best-first search over prefixes, ordered by a noisy value function."""
    frontier, tie, best_leaf = [(-1.0, 0, [])], 0, (-9.0, None)
    while frontier:
        _, _, node = heapq.heappop(frontier)
        for _ in range(b):
            if not budget.spend(2): return best_leaf[1]   # one step + one value call
            child = node + [call_policy(task, rng)]
            v = call_value(child, sigma, rng)
            if len(child) == D:
                if v > best_leaf[0]: best_leaf = (v, child)
                if budget.spend(1) and call_verifier(child, rng): return child
            else:
                tie += 1; heapq.heappush(frontier, (-v, tie, child))
    return best_leaf[1]

def correct(traj): return traj is not None and all(a == 0 for a in traj)

def run(n_tasks=1500, budgets=(18, 36, 72, 144, 288, 576), seed=0):
    rng = random.Random(seed)
    tasks = [{"ps": rng.uniform(0.55, 0.95)} for _ in range(n_tasks)]
    p1 = statistics.fmean(t["ps"] ** D for t in tasks)
    print(f"{n_tasks} tasks, D={D} steps; mean pass@1 of one full sample = {p1:.3f}")
    print(f"verifier: q={Q_ACC}, r(near-miss)={R_NEAR}, r(far)={R_FAR}\n")
    strategies = {
        "oracle pass@N": None,
        "best-of-N + verifier": lambda t, B, g: best_of_n(t, B, g),
        "refine (critic 60%)": lambda t, B, g: refine(t, B, g),
        "tree, value sd=0.15": lambda t, B, g: tree_search(t, B, g, 0.15),
        "tree, value sd=0.60": lambda t, B, g: tree_search(t, B, g, 0.60),
    }
    print(f"{'strategy':22}" + "".join(f"{b:>8}" for b in budgets) + "   (budget in calls)")
    for name, fn in strategies.items():
        row = f"{name:22}"
        for B in budgets:
            if fn is None:                       # coverage with N = B // (D+1) whole samples
                N = B // (D + 1)
                acc = statistics.fmean(1 - (1 - t["ps"] ** D) ** N for t in tasks)
            else:
                g = random.Random(seed * 1000 + B)
                acc = statistics.fmean(correct(fn(t, Budget(B), g)) for t in tasks)
            row += f"{acc:8.3f}"
        print(row)
    print("\nBy difficulty at budget 144 (accuracy):")
    bins = [("hard  p1<0.05", lambda p: p < 0.05), ("mid   0.05-0.3", lambda p: 0.05 <= p < 0.3),
            ("easy  p1>=0.3", lambda p: p >= 0.3)]
    for label, pred in bins:
        sub = [t for t in tasks if pred(t["ps"] ** D)]
        cells = []
        for short, (name, fn) in zip(("BoN", "refine", "tree.15", "tree.60"), list(strategies.items())[1:]):
            g = random.Random(seed + 7)
            cells.append(f"{short} {statistics.fmean(correct(fn(t, Budget(144), g)) for t in sub):.2f}")
        print(f"  {label} (n={len(sub):3d}): " + "  ".join(cells))
    print("\nMean calls actually used at budget 576 (early stopping saves compute):")
    for name, fn in list(strategies.items())[1:]:
        g, used = random.Random(seed + 9), []
        for t in tasks[:500]:
            B = Budget(576); fn(t, B, g); used.append(B.used)
        print(f"  {name:22} {statistics.fmean(used):7.1f}")

if __name__ == "__main__":
    run()
```

Output (real run):

```text
1500 tasks, D=8 steps; mean pass@1 of one full sample = 0.175
verifier: q=0.9, r(near-miss)=0.25, r(far)=0.05

strategy                    18      36      72     144     288     576   (budget in calls)
oracle pass@N            0.289   0.426   0.568   0.699   0.812   0.902
best-of-N + verifier     0.266   0.348   0.433   0.456   0.468   0.467
refine (critic 60%)      0.309   0.454   0.579   0.607   0.616   0.640
tree, value sd=0.15      0.000   0.208   0.735   0.771   0.764   0.761
tree, value sd=0.60      0.000   0.114   0.522   0.587   0.621   0.600

By difficulty at budget 144 (accuracy):
  hard  p1<0.05 (n=502): BoN 0.17  refine 0.46  tree.15 0.52  tree.60 0.33
  mid   0.05-0.3 (n=651): BoN 0.49  refine 0.63  tree.15 0.84  tree.60 0.67
  easy  p1>=0.3 (n=347): BoN 0.79  refine 0.81  tree.15 0.97  tree.60 0.89

Mean calls actually used at budget 576 (early stopping saves compute):
  best-of-N + verifier      54.7
  refine (critic 60%)       32.0
  tree, value sd=0.15       59.5
  tree, value sd=0.60       77.5
```

**What to notice**

- **Coverage grows, best-of-N stalls.** Oracle pass@N climbs from 0.289 to 0.902, but best-of-N stops near 0.47 from 144 calls on: four times the budget buys 1 point. The near-miss false-positive rate (0.25) sets a precision ceiling, exactly as M2 predicts.
- **A good partial-state scorer is worth more than more samples.** With an informative value function, tree search reaches 0.735 at 72 calls, against 0.433 for best-of-N and 0.568 for the oracle that would need a perfect selector. It wins in every difficulty bucket at 144 calls.
- **Tree search has a minimum budget.** At 18 calls it returns nothing, because it cannot reach depth 8 and verify a leaf; at 36 it is still behind best-of-N. Search over partial states pays only once the budget covers at least one full path plus exploration.
- **A noisy scorer erases much of the advantage.** Raising the value noise from 0.15 to 0.60 costs 14–21 points at 72 calls and above; at 72 calls the noisy tree (0.522) falls behind refinement (0.579). Measure the value function before trusting search.
- **The final selector still binds.** Even the best tree search plateaus near 0.76, because its last step uses the same fallible verifier. Search moves the plateau; only a more precise check removes it.
- **Refinement is only as good as its critic.** With the critic's localization set to 0 (it blames a random step), a separate run of the same code gave 0.365, 0.385 and 0.420 at 72, 144 and 576 calls, below best-of-N. At 0.9 it gave 0.645, 0.683 and 0.669. The 60% critic sits in between.
- **Early stopping makes the cap cheap.** At a cap of 576 calls, the strategies spend only 32–78 calls per task on average. The cost driver is not the cap but how often the verifier says yes.

### Example 2 (numeric walkthrough): where should the next 10× of compute go?

**Scenario (own numbers).** A coding agent resolves issues in a client's repository. On a 200-task development set it has pass@1 p = 0.30. Each run is judged by an LLM verifier measured on the agent's own outputs at q = 0.85 (accepts correct patches) and r = 0.15 (accepts wrong ones). Production uses up to k = 4 rollouts with the first-accepted policy. Cost unit: one rollout = 1.0 rollout-equivalent (RE); one judge call = 0.1 RE. The team has approval to spend up to 10× the current per-task compute. Formulas are M2's.

**Step 1: measure the three numbers.** pass@1 = 30.0%. Oracle pass@4 = 1 − 0.7^4 = 76.0%. Selected accuracy: a = 0.3 · 0.85 + 0.7 · 0.15 = 0.255 + 0.105 = 0.360, so P\_4 = (0.255 / 0.36)(1 − 0.64^4) + 0.64^3 · 0.3 · 0.15 = 0.708 · 0.832 + 0.012 = 60.1%. Expected attempts (1 − 0.64^4) / 0.36 = 2.31, so expected cost is 2.31 × 1.1 = 2.5 RE per task. The selector's debt is 76.0 − 60.1 = 16 points, and the plateau (precision) is only 70.8%. Diagnosis by L20's rule: the selector, not the generator, is the first problem.

**Step 2: price the options.**

| Option | What changes | p | q | r | k | Selected accuracy | Limit | Expected cost (RE) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Baseline | — | 0.30 | 0.85 | 0.15 | 4 | 60.1% | 70.8% | 2.31 × 1.1 = 2.5 |
| A. 10× the samples | Cap k at 40 | 0.30 | 0.85 | 0.15 | 40 | 70.8% | 70.8% | 2.78 × 1.1 = 3.1 |
| B. Better judge | 5 votes per attempt, majority; effective q, r after correlation | 0.30 | 0.92 | 0.06 | 4 | 68.8% | 86.8% | 2.46 × 1.5 = 3.7 |
| B + more samples | Same judge, cap 12 | 0.30 | 0.92 | 0.06 | 12 | 85.9% | 86.8% | 3.11 × 1.5 = 4.7 |
| C. Refinement with tests | Each rollout runs generated tests and repairs once; raises p, doubles rollout cost | 0.42 | 0.85 | 0.15 | 4 | 73.8% | 80.4% | 2.04 × 2.1 = 4.3 |
| C + B | Both | 0.42 | 0.92 | 0.06 | 4 | 82.1% | 91.7% | 2.11 × 2.5 = 5.3 |

The effective judge rates for option B need care. Five *independent* votes at q = 0.85 and r = 0.15 would give a majority with q ≈ 0.973 and r ≈ 0.027 (binomial tails). Votes from one model share blind spots, so the table assumes a more modest q = 0.92 and r = 0.06. Measure this on held-out labelled runs before believing it.

**Step 3: read the table.** Option A buys 10.7 points and then stops: with early stopping, the larger cap is barely used (2.78 attempts on average), and the precision ceiling (70.8%) is already reached. Ten times the *cap* is not ten times the *spend*, and it is not ten times the accuracy either. Option B alone at k = 4 buys less (8.7 points), but it lifts the ceiling to 86.8%, which makes extra samples worth having again: B with k = 12 reaches 85.9% at under 2× the baseline spend. Option C raises coverage and the ceiling together by improving the generator with real feedback. C + B reaches 82.1% at k = 4 with the fewest expected attempts (2.11), though each attempt now includes a sequential repair round.

**Step 4: the hard tail.** Split out the 20% of tasks with p ≈ 0.05. Baseline: P\_4 = 13.2% with a ceiling of 23.0%. Raising k to 40 gives 23.0% (the ceiling). The better judge at k = 4 gives only 16.0%, because four attempts rarely contain a correct patch (pass@4 = 18.5%). Only the combination works: better judge *and* k = 40 gives 44.1%, at 9.58 expected attempts (14.4 RE per task). On hard tasks, precision is what makes a large k worth paying for, and a large k is what gives precision something to find.

**Step 5: allocate.** A sensible policy spends by difficulty, in the spirit of Snell et al. (2024): build the 5-vote judge first (it helps every bucket), use k = 4 with test-based repair on tasks the agent usually solves, and allow k up to 40 only on tasks flagged as hard (for example, by a failed first attempt or a low first-judge score). Expected spend stays far below the 10× approval, and the remaining budget is better spent on labelling runs to measure q and r, and on fine-tuning from the accepted trajectories (Core concept 9).

**What to notice**

- **Measure before buying.** pass@1, pass@k and selected@k on your own tasks decide the answer; the same 10× is wasted on samples in one setting and essential in another.
- **Precision first.** Every option that lowered r beat the option that only raised k. M2's sensitivity result (a unit of r is worth q / r units of q) predicts this.
- **Caps are not costs.** With a first-accepted policy, expected attempts stay near 1/a. Budget approvals should be written as expected cost per task plus a tail cap, not as k.
- **Easy and hard tasks want different spending.** Refinement and a better judge cover the easy majority; only the hard tail needs breadth, and only once the judge is precise.
- **Latency is part of the price.** Options C and C + B add a sequential repair round per rollout. If the client needs answers in under five minutes, prefer B with parallel rollouts and keep C for overnight jobs.

## Design patterns, pitfalls and checklist

Good test-time search designs share one habit: they measure coverage, selection and cost separately, and spend on whichever is the binding constraint.

### Named patterns and when to use them

- **Sample-then-verify with early stop.** Run attempts in parallel waves; return the first that passes a trusted check. Use when a precise check exists (tests, a proof checker, a schema validator). Cheap in expectation because most tasks stop after a few attempts.
- **Execution consensus.** Run all candidate programs on shared generated inputs and pick from the largest behaviour cluster (MBR-Exec, AlphaCode). Use for code when no reference tests exist; inputs need no expected outputs.
- **Vote on extracted answers.** Self-consistency over short, comparable answers. Use for numeric or multiple-choice outputs; avoid when one popular misconception dominates (M3).
- **Summarize, then tournament.** Compress each trajectory into a structured summary and select with repeated small-group judge votes (RTV). Use for long agent runs that no judge can read whole.
- **Repair with ground-truth feedback.** Refine only on signals from the world: failing tests, compiler errors, Lean messages, tool errors (Self-Debugging, DeepSeek-Prover). Use when such signals exist; never let self-critique alone overwrite an answer.
- **Parallel-distill-refine.** Generate several drafts, distill a bounded digest, condition the next round on it (PDR). Use when drafts contain complementary partial insights and context length is the constraint.
- **Best-first over read-only actions.** Branch only over actions that do not change the world (open, search, filter, read), commit the single state-changing action after search (L21's shopping-cart fix). Use for web and computer-use agents.
- **Snapshot-backed search.** Run each branch from a VM, container or database snapshot instead of reset-and-replay. Use when backtracking is frequent and the environment can be captured.
- **One-step lookahead with replanning (MPC).** Imagine one step with a world model, act, observe, replan (WebDreamer). Use when a world model exists but its multi-step accuracy has not been measured.
- **Width-first decomposition.** Draw the task DAG, compute work and critical path, and parallelize only wide sections; make integration a tested task (LLMCompiler, MACU, CAID). Use for tasks with independent subtasks.
- **Difficulty-adaptive budget.** Estimate difficulty cheaply (first attempt fails, low judge confidence) and escalate from refinement to breadth to search (Snell et al.). Use whenever task difficulty varies.
- **Search-to-train flywheel.** Log every search run with outcomes; fine-tune the policy on accepted trajectories and the verifier on labelled ones (Expert Iteration, SWE-Gym). Use when the same task family recurs.

### Failure modes

| Failure | Symptom | Fix |
| --- | --- | --- |
| Precision plateau | Selected accuracy flat while pass@k keeps rising | Lower the verifier's false-positive rate; stop adding samples |
| Best-of-N over-optimization | Accuracy falls as N grows | Weighted voting, a held-out judge, cap N, or ensemble scorers |
| Correlated samples | pass@k barely above pass@1 | Vary prompts, tools, seeds, modes; avoid sharing before diversity is spent |
| Self-correction flips right to wrong | Refinement lowers accuracy on tasks that were initially solved | Gate refinement on an external check; keep the original if the check passed |
| Secret oracle in evaluation | Refinement "stops when correct" using hidden labels | Use only signals available at test time; audit the stopping rule |
| Value function cannot rank partial states | Tree search no better than best-of-N at higher cost | Measure value accuracy on labelled prefixes; fall back to breadth |
| Search-induced side effects | Duplicate orders, emails, file writes after backtracking | Branch only over read-only actions; snapshots; human approval for irreversible steps |
| Replay divergence | A replayed prefix lands on a different page (prices changed, item sold out) | Snapshots; verify the replayed state before expanding |
| Imagined horizon too long | Plans rely on links or states that do not exist | One-step lookahead; measure per-step world-model accuracy |
| Coordination swamps parallelism | Decomposed agent slower than single agent | Compute critical path / work; batch dispatch; avoid chains |
| Integration breaks | Subtasks pass, joined result fails | Explicit merge and integration tests at every join |
| Summary hides reward hacking | Judge picks a trajectory that edited the tests | Include diffs of test files and policy checks in summaries |
| Selector debt unmeasured | Team keeps buying samples without gains | Log pass@1, pass@k, selected@k per difficulty bucket |
| Sharpened model loses coverage | After RL, pass@k at large k drops | Track pass@k during training; diversity-aware objectives |
| Unfair comparisons | Search system compared with single-attempt baselines | Report k, selector, tokens and wall-clock per task; compare at equal compute |

### Checklist

- [ ] Measure pass@1, pass@k (unbiased estimator) and selected@k on a development set before adding search.
- [ ] Split the measurements by difficulty bucket; plan different budgets for easy and hard tasks.
- [ ] Measure the verifier's q and r on the generator's own outputs at the deployed k.
- [ ] Use ground-truth checks (tests, validators, proof checkers) wherever they exist; prefer execution over judgment.
- [ ] Use a first-accepted policy with early stopping, and budget expected cost plus a tail cap, not just k.
- [ ] Diversify samples deliberately (prompts, tools, modes) and check that pass@k actually rises.
- [ ] Gate every refinement loop on an external signal; never let self-critique alone overwrite an answer.
- [ ] For tree search, validate the value function on labelled partial states before deployment.
- [ ] Classify every action as read-only or state-changing; keep state-changing actions out of branches.
- [ ] Isolate attempts (fresh sandbox, snapshot, git worktree) so they cannot see each other's side effects.
- [ ] Default world-model lookahead to one step until per-step accuracy is measured.
- [ ] Before parallelizing, draw the task DAG and compute work, critical path and coordination time.
- [ ] Report accuracy with k, the selector, tokens, calls and wall-clock time per task, against an equal-compute baseline.
- [ ] Report pass^k as well as pass@k if the agent will run unattended.
- [ ] Log full trajectories, summaries and outcomes for verifier and policy training.

## Landscape

The field splits into search methods for agents, selection and verification methods, and studies of how to allocate compute; the tables list each with its headline numbers, newest first within each table.

### Search, refinement and decomposition systems

| Name | What it is | Key numbers | Source |
| --- | --- | --- | --- |
| WHALE (Kim et al., 2026) | Alternates rejection-sampling fine-tuning of weights with Meta-Harness search | SearchQA / Math / Chess 48.3 / 24.8 / 29.8 vs 38.3 / 0.4 / 19.8 for harness search alone (small Qwen3.5 agents) | L20 |
| Meta-Harness (Lee et al., 2026) | Coding-agent proposer rewrites harness code, reading all prior candidates' code, traces and scores | +7.7 points over a state-of-the-art context-management system on online text classification with 4× fewer context tokens; +4.7 on 200 IMO-level problems | L20 |
| Summaries + RTV (Kim et al., 2026) | Structured trajectory summaries; recursive tournament voting; reuse of selected summaries | SWE-bench Verified 70.9% → 77.6%; Terminal-Bench v2.0 46.9% → 59.1% (Claude-4.5-Opus) | L20 |
| MACU (Koh, Salakhutdinov and Fried, 2026) | Manager keeps a mutable task DAG; parallel computer-use workers on separate VMs | Odysseys 8.5% → 34.0% and 162.4 → 110.3 min; replanning budget 0 → 10 lifts success 25.0% → 58.3% | L21, L5 |
| RAO (Gandhi et al., 2026) | One trained policy that decides when and how to delegate recursively | TextCraft-Synth 73% → 96%; DeepDive 24% → 40% but 13.3 → 233.0 s | L21, L18 |
| CAID (Geng and Neubig, 2026) | Async SWE agents in git worktrees; manager merges and runs integration tests | Commit0-Lite score peaks near 59% at 4 engineers, near 50% at 8 (read off chart) | L21, L18 |
| RLM (Zhang, Kraska and Khattab, 2025/2026) | Long prompt as a REPL variable; recursive LM subcalls on snippets | OOLONG-Pairs F1 0.1 (direct) → 76.0 (depth 3); BrowseComp-Plus 91.3 (depth 1) | L21 |
| PDR (Madaan et al., 2025) | Parallel drafts, distilled into a bounded workspace, then refined | Up to about +11% AIME 2024, +9% AIME 2025 over long CoT at matched sequential budget | L20 |
| RSA (Venkatraman et al., 2025) | Population of chains recombined by model aggregation | Qwen3-4B-Instruct-2507 competitive with DeepSeek-R1 and o3-mini (high) on AIME-25, HMMT-25, LiveCodeBench-v6 | L20 |
| CWM (Meta FAIR, 2025) | 32B open-weights code world model trained on execution traces and Docker trajectories | 5T tokens of code world-modeling mid-training | L21 |
| Test-Time Interaction (Shen et al., NeurIPS 2025) | Matched-compute comparison: think longer, best-of-N per step, or act more | Interaction scaling peaks near 0.285 vs 0.265 (budget forcing) and 0.25 (best-of-N) | L5 |
| Koh et al. tree search (2024; TMLR 2025) | Best-first search over real browser states with a multimodal value function; reset and replay | VisualWebArena 18.9% → 26.4%; WebArena 15.0% → 19.2% | L21, L7 |
| WebDreamer (Gu et al., 2024/2025) | LLM simulates the page each action would produce; executes the best; replans | Online-Mind2Web: reactive 26%, horizon 1 37%, horizons 2–3 32% | L21 |
| DeepSeek-Prover-V1.5 (Xin et al., ICLR 2025) | Truncate-and-resume tree search over Lean-checked proof states (RMaxTS) | 63.5% miniF2F-test; 25.3% ProofNet | L21 (paper numbers beyond slides) |
| ReST-MCTS\* (Zhang et al., NeurIPS 2024) | Tree search over reasoning steps; trains a PRM and the policy alternately | Expert Iteration for LLM reasoning | L21 |
| Stream of Search (Gandhi et al., COLM 2024) | Trains on serialized search traces including failures | 25.73% (optimal paths) → 51.27% (SoS) → 56.52% (SoS + APA) | L21 |
| LATS (Zhou et al., ICML 2024) | MCTS with an LLM policy, LM value and verbal reflection | 92.7% pass@1 on HumanEval with GPT-4 (paper) | L21 |
| Graph of Thoughts (Besta et al., AAAI 2024) | Thoughts form a graph; aggregation merges branches | Sorting median error about −62% and cost >31% lower vs ToT | L21 |
| LLMCompiler (Kim et al., ICML 2024) | Planner emits a tool-call DAG; tasks dispatched when inputs are ready | Parallel function calling | L21 |
| Tree of Thoughts (Yao et al., NeurIPS 2023) | LLM proposes and scores thoughts; beam-style BFS | Game of 24: 4.0% (CoT), 9.0% (CoT-SC), 74% (ToT, b = 5) | L21 |
| RAP (Hao et al., EMNLP 2023) | One LLM as agent and world model inside MCTS | Blocksworld, GSM8K, logical reasoning | L21 |
| Reflexion (Shinn et al., NeurIPS 2023) | Verbal reflection stored across retries | HotpotQA example: one battle → campaign | L20 |
| Self-Refine (Madaan et al., 2023) and Self-Debugging (Chen et al., 2023) | Self-critique loop; execution-feedback debugging | Self-correction without oracle: 39.8% correct → incorrect on CommonSenseQA (Huang et al.) | L20 |

### Selection, verification and allocation studies

| Name | What it is | Key numbers | Source |
| --- | --- | --- | --- |
| τ-bench pass^k (Yao et al., 2024) | Probability that all k runs succeed | GPT-4o pass^8 below 25% on retail | L22, T9 |
| Inference Scaling fLaws (Stroebl, Kapoor and Narayanan, 2024) | Limits of resampling with imperfect verifiers | False positives cap resampling; weaker models cannot match a stronger single attempt | L20 |
| Snell et al. (2024) | Compute-optimal allocation between PRM search and sequential revision, by difficulty | >4× efficiency over best-of-N; FLOPs-matched, beats a 14× larger model on problems with non-trivial base success | [arXiv](https://arxiv.org/abs/2408.03314) |
| Large Language Monkeys (Brown et al., 2024) | Repeated sampling at scale | Coverage rises over four orders of magnitude; SWE-bench Lite 15.9% → 56% with 250 samples; voting and RMs plateau after several hundred samples | L20, [arXiv](https://arxiv.org/abs/2407.21787) |
| Inference Scaling Laws (Wu et al., 2024) | Compute-optimal inference across model sizes and seven strategies | Llemma-7B with tree search beats Llemma-34B on MATH | [arXiv](https://arxiv.org/abs/2408.00724) |
| SWE-Gym verifier (Pan et al., 2024/2025) | Outcome verifier trained on OpenHands runs | SWE-bench Verified about 20.6% (greedy) → 32% at 16 rollouts | L6, L20 |
| MBR-Exec (Shi et al., 2022) and AlphaCode (Li et al., 2022) | Execution-based consensus; massive sampling plus behavioural clustering | Up to 10 submissions from the largest clusters | L20 |
| Self-consistency (Wang et al., 2022/2023) | Majority vote over sampled reasoning paths = MBR with 0–1 loss | Llama-3-8B MATH: votes plateau near 0.41 while coverage nears 0.98 (Monkeys) | L20 |
| Codex (Chen et al., 2021) | pass@k, unbiased estimator, reranking heuristics | HumanEval oracle about 0.74 at k = 100 vs about 0.35 for mean log-prob ranking | L6, L20 |
| Lightman et al. (2023) | Process vs outcome reward models for best-of-N | PRMs better for selection on MATH | L20, L21 |

## Open problems

The central open problem is that generation scales and verification does not; most of the questions below are versions of it.

1. **Verifiers for open-ended agent work.** Tests exist for code and proof checkers for mathematics. For research reports, designs, migrations and customer emails, the only selector is a judge, with all the self-critique problems of L20's slide 20. *Why it is hard:* the judge must be more reliable than the generator on the generator's own errors, yet both are trained on similar data and share blind spots, and labelling ground truth for long tasks costs as much as doing them (L22's crossing curves).
2. **Value functions for partial agent states.** Tree search needs a scorer for unfinished work. Games have value networks trained on outcomes; web and desktop states have only LLM judges. *Why it is hard:* progress on long tasks is often invisible until late (a correct setup step looks like a wrong one), credit for the final outcome is delayed, and training a value model needs many labelled prefixes from the same distribution the search will visit.
3. **Measuring verifier error where it is used.** M2's ceiling depends on q and r for the deployed generator, at the deployed k and difficulty. *Why it is hard:* measuring them needs labels that are missing at test time, the errors correlate with the generator's favourite mistakes, and both drift when the generator is trained against the same verifier.
4. **Compute-optimal allocation for agents, not just answers.** Snell et al.'s difficulty-adaptive policy was developed on math with PRMs. Agents add tool latency, environment cost, side effects and multi-hour wall clock. *Why it is hard:* difficulty must be predicted before spending, cheap difficulty signals (first-attempt failure, judge confidence) are noisy, and the cost model has more dimensions than FLOPs.
5. **Internal versus external search.** Reasoning models learn to explore and backtrack inside one sequence; tree search wraps exploration around the model. *Why it is hard:* fair comparisons need matched compute, matched training data and matched evaluation, and the answer likely depends on whether a cheap exact checker exists (Lean, tests) and how structured the action space is.
6. **Diversity without losing pass@1.** Search needs coverage; standard RL sharpens. Diversity-aware objectives (Rewarding the Unlikely, Differential Smoothing, MaxRL) are early. *Why it is hard:* the training signal for "be different and still correct" is sparse, and diversity in text is not the same as diversity in strategy.
7. **Safe search in the real world.** Search multiplies the number of actions an agent takes and therefore its exposure to irreversible side effects. *Why it is hard:* deciding which actions are state-changing on an arbitrary website or API has no general classifier, live sites have no reset button, and snapshots do not capture third-party server state.
8. **Calibrated world models.** A world model that knew how sure it was could pick its horizon per step instead of a fixed one. *Why it is hard:* LLM simulators produce fluent predictions with no reliable confidence, and planners exploit exactly the states where they are wrong.
9. **Credit assignment for learned decomposition.** RAO shows delegation can be trained, but deep recursion trees and asynchronous subcalls make it hard to tell which delegation decision caused a success. *Why it is hard:* rewards arrive once per root task while decisions are spread across many agents and times.
10. **Fair reporting.** Numbers from best-of-N with a learned selector are not comparable with single-attempt numbers, and wall-clock and dollar costs are often omitted. *Why it is hard:* there is no agreed unit of test-time compute across tokens, tool calls, environment time and human review, so equal-compute baselines must be designed per paper.

## Glossary

The terms below are used throughout this sheet, in alphabetical order.

| Term | Meaning |
| --- | --- |
| Best-first search | Tree search whose frontier is a priority queue ordered by a value estimate; always expands the most promising partial state. |
| Best-of-N | Generate N candidates and return the one a scorer rates highest (or, in the first-accepted variant, the first one a verifier accepts). |
| Coverage | The fraction of tasks for which at least one generated candidate is correct; measured by pass@k. |
| Critical path | The longest chain of dependent tasks in a task graph; with coordination time, it lower-bounds the makespan. |
| Decomposition | Splitting a task into complementary subtasks, possibly run in parallel, whose outputs must all succeed and be integrated. |
| Execution consensus | Selecting a program by grouping candidates on their outputs for shared inputs and choosing from the largest group (MBR-Exec, AlphaCode). |
| Expert Iteration | Training loop in which search (the expert) makes improved decisions and the policy (the apprentice) is trained to imitate them. |
| Frontier | The set of partial solutions waiting to be expanded in a search. |
| Imperfect-verifier ceiling | The limit of selected accuracy as k grows under a first-accepted policy: pq / (pq + (1 − p)r), the verifier's precision. |
| Makespan | Elapsed time from the start of a parallel job to its finish. |
| MCTS | Monte Carlo tree search: repeated selection, expansion, evaluation and backup of values through a tree of states. |
| Minimum Bayes risk (MBR) | Choosing the candidate with the lowest expected loss against the model's distribution; with 0–1 loss on answers it is majority voting. |
| Model predictive control (MPC) | Plan a few steps with a model, execute one real step, observe and replan. |
| pass@k | Probability that at least one of k independent attempts succeeds; 1 − (1 − p)^k for one task. |
| pass^k | Probability that all k independent attempts succeed; p^k for one task. A reliability measure. |
| Process reward model (PRM) | A model that scores intermediate steps of a solution rather than only its final outcome. |
| PUCT | AlphaZero's selection rule: Q(s, a) + c · P(s, a) · √N(s) / (1 + N(s, a)). |
| Refinement | Sequential revision of a candidate using feedback on the previous version. |
| Reset and replay | Backtracking in a real environment by restoring the start state and re-executing the stored action prefix. |
| Selected accuracy (selected@k) | Probability that the candidate a system returns from k attempts is correct. |
| Selector debt | pass@k minus selected@k: correct candidates generated but not returned. |
| Self-consistency | Sample several reasoning paths and return the most common final answer. |
| Sharpening | RL raising pass@1 by concentrating probability on familiar solutions, often lowering pass@k at large k. |
| Test-time compute | Computation spent on a task after training: tokens, model calls, tool calls and wall-clock time. |
| World model | A model that predicts the next state (and possibly reward) given a state and an action, used to plan without acting. |

## Practice questions

Fifteen questions, from recall to design; the numbers are new, so work them before reading the answers.

1. Define pass@k, selected@k and pass^k in one sentence each, and say which one a deployed unattended agent should be judged by.

   **Answer:** pass@k is the probability that at least one of k attempts is correct (the oracle ceiling). selected@k is the probability that the one candidate the system returns is correct. pass^k is the probability that all k independent runs succeed. An unattended agent should be judged by pass^k (consistency) together with selected accuracy of whatever selection it uses; pass@k only describes what a perfect selector could achieve.
2. Name the five ways to spend test-time compute and the one resource each one needs most.

   **Answer:** Breadth needs a selector; depth (refinement) needs a feedback signal better than chance; tree search needs a scorer for partial states and cheap backtracking; simulation needs an accurate world model; decomposition needs a task graph with independent parts and an integration check.
3. A model is sampled n = 12 times on a task and c = 3 samples are correct. Compute pass@4 with the unbiased estimator and with the plug-in 1 − (1 − c/n)^4. Which is biased and in which direction?

   **Answer:** Unbiased: 1 − C(9, 4)/C(12, 4) = 1 − 126/495 = 0.745. Plug-in: 1 − 0.75^4 = 0.684. The plug-in is biased low, because (1 − x)^4 is convex, so by Jensen's inequality the expected plug-in failure term exceeds (1 − p)^4.
4. p = 0.10, q = 0.80, r = 0.05, first-accepted policy. What is the selected-accuracy ceiling? What if r drops to 0.02? About how many attempts are needed to get within 1% of the first ceiling?

   **Answer:** a = 0.08 + 0.045 = 0.125; ceiling 0.08 / 0.125 = 64%. With r = 0.02: 0.08 / (0.08 + 0.018) = 81.6%. Within 1% needs (1 − a)^k ≤ 0.01, so k ≥ ln 0.01 / ln 0.875 ≈ 34.5, about 35 attempts; the expected number actually run approaches 1/a = 8.
5. Why can best-of-N with a learned reward model get *worse* as N grows, while first-accepted with a fixed verifier only plateaus?

   **Answer:** Best-of-N takes the argmax of N noisy scores, so as N grows it increasingly selects the candidate the scorer overrates most: over-optimization against the scorer's flaws (L20's bending curves for Llama-3-8B). First-accepted uses a fixed accept rule, so its accuracy converges to the verifier's precision and cannot fall below it.
6. Three samples are drawn from an answer distribution: correct 0.5, wrong A 0.3, wrong B 0.2. Compute plurality-vote accuracy with random tie-breaking. Will it reach 1 as N grows?

   **Answer:** At least two correct: 3 · 0.5² · 0.5 + 0.5³ = 0.5. All three different: 3! · 0.5 · 0.3 · 0.2 = 0.18, won one third of the time, adding 0.06. Total 0.56. Yes, it tends to 1, because the correct answer is the unique mode; the speed is set by (√0.5 − √0.3)² ≈ 0.034 per sample (M3).
7. Huang et al. found that self-correction moved 39.8% of CommonSenseQA answers from correct to incorrect. Explain the mechanism, and give a design that keeps refinement's benefits.

   **Answer:** Asking a model to "review your answer" pushes it to change answers, and the same model that made an error judges it, so blind spots persist while correct answers get second-guessed. Keep refinement but gate it on an external signal: refine only when a test, compiler, checker or independent verifier flags a failure, and keep the original when the check passes.
8. PUCT with c = 2 and N(s) = 16. Children: A (P = 0.7, N = 10, Q = 0.40), B (P = 0.2, N = 5, Q = 0.55), C (P = 0.1, N = 0, Q = 0). Which is selected? If its leaf returns v = 0.1, which is selected next?

   **Answer:** √16 = 4. A = 0.40 + 2 · 0.7 · 4/11 = 0.909; B = 0.55 + 2 · 0.2 · 4/6 = 0.817; C = 0 + 2 · 0.1 · 4/1 = 0.800. A is selected. Backup: N(A) = 11, Q(A) = (4.0 + 0.1)/11 = 0.373; N(s) = 17, √17 = 4.123. A = 0.373 + 5.772/12 = 0.854; B = 0.55 + 1.649/6 = 0.825; C = 0.825. A is selected again, though its lead has shrunk from 0.09 to 0.03.
9. A best-first web search does 25 expansions at average depth 3. Reset takes 8 s, each replayed action 2 s, a new action 3 s and a value call 4 s; children are scored in parallel. Compute search time per task with reset and replay and with 3 s snapshot restores.

   **Answer:** Reset and replay: 8 + 3 · 2 + 3 + 4 = 21 s per expansion, 525 s per task. Snapshots: 3 + 3 + 4 = 10 s, 250 s per task, a 52% saving. Snapshots also restore server-side state if the server runs inside the snapshot, which replay on a live site cannot guarantee.
10. In the same search, 15% of expansions involve a state-changing action. What is the chance that 12 expansions trigger at least one, and what should the design do about it?

    **Answer:** 1 − 0.85^12 = 1 − 0.142 = 0.858, about 86%. Classify actions before they become branches: search only over read-only actions, execute the single state-changing action once after search, and put irreversible steps behind snapshots or human approval (L21 slides 41–42).
11. A world model predicts each next web page correctly with probability 0.85. What is the chance a 3-step imagined plan is fully correct, and what horizon would you start with?

    **Answer:** 0.85³ ≈ 0.614, so about 39% of three-step plans rest on at least one false premise. Start with one-step lookahead plus replanning (MPC), as WebDreamer found best (37% vs 32% for longer horizons), and lengthen only after measuring accuracy and the benefit per extra step.
12. A DAG: plan (1 s) → {A 5 s, B 3 s, C 6 s}; D (2 s) needs A and B; E (4 s) needs C and D. Compute work, span, best makespan with 3 workers, and the makespan when one manager spends 0.5 s dispatching each task serially.

    **Answer:** Work = 1 + 5 + 3 + 6 + 2 + 4 = 21 s. Paths: plan–A–D–E = 12, plan–B–D–E = 10, plan–C–E = 11, so span = 12 s and the best makespan is 12 s (1.75×). With dispatch: plan starts at 0.5, ends 1.5; A, B, C start at 2.0, 2.5, 3.0 and end at 7.0, 5.5, 9.0; D starts at 7.5, ends 9.5; E starts at 10.0, ends 14.0. Makespan 14 s, speed-up 1.5×. More workers would not help; the span and the manager bind.
13. Your agent's dev-set numbers are pass@1 = 0.25, pass@8 = 0.78 and selected@8 = 0.41. The team proposes going to k = 32. Argue for a different plan.

    **Answer:** The selector's debt is 0.78 − 0.41 = 37 points, so the answer is generated but not chosen; more samples mostly add candidates the selector cannot find, and a learned scorer may even get worse with N. Spend first on precision: execution-based checks or generated tests, repeated judge votes or summaries plus a tournament, and measuring q and r on the agent's outputs. Revisit k only after selected@8 approaches pass@8.
14. A colleague reports that a five-agent debate system beats a single agent by 9 points on a benchmark. What baseline and measurements would you ask for before believing that communication helped?

    **Answer:** Compare against five independent attempts with the same total compute and a selector (pass@5 or best-of-5), as L18 does with team@k versus pass@k; on Terminal-Bench 2.0 that baseline beat the communicating team. Ask for tokens and wall-clock per task, variance across seeds, the selector used, and whether the task has checkable partial progress. Also check whether a plain majority vote over the same samples recovers most of the gain.
15. Design a loop that turns test-time search for a web-shopping agent into training data. Say what the expert, scorer and training target are, and name two ways it could go wrong.

    **Answer:** Expert: best-first search over read-only actions in snapshot-backed sandboxes, with the purchase executed once at the end. Scorer: a final-state check on the cart and order database, plus a value judge for ranking partial states. Training target: fine-tune the policy on accepted trajectories (rejection-sampling fine-tuning, Expert Iteration) and the value judge on labelled prefixes. Risks: the policy may sharpen and lose the diversity search needs (track pass@k), and if the checker has false positives the loop trains on and amplifies wrong behaviour (reward hacking; T12).

## References and further reading

The list starts with the papers that define the topic's core quantities, then the systems the lectures use as evidence, then tutorials; every link was opened to confirm its title.

### Core papers

- [Scaling LLM Test-Time Compute Optimally can be More Effective than Scaling Model Parameters](https://arxiv.org/abs/2408.03314) — Snell, Lee, Xu and Kumar, 2024 — difficulty-adaptive allocation between PRM search and sequential revision; >4× efficiency over best-of-N.
- [Large Language Monkeys: Scaling Inference Compute with Repeated Sampling](https://arxiv.org/abs/2407.21787) — Brown et al., 2024 — coverage scaling over four orders of magnitude, and the plateau of practical selectors.
- [Inference Scaling Laws: An Empirical Analysis of Compute-Optimal Inference for Problem-Solving with Language Models](https://arxiv.org/abs/2408.00724) — Wu, Sun, Li, Welleck and Yang, 2024 — smaller model plus tree search can beat a larger model at equal compute.
- [The Limits of Inference Scaling Through Resampling](https://arxiv.org/abs/2411.17501) (first released as "Inference Scaling fLaws") — Stroebl, Kapoor and Narayanan, 2024 — the formal version of the imperfect-verifier ceiling.
- [From Decoding to Meta-Generation: Inference-time Algorithms for Large Language Models](https://arxiv.org/abs/2406.16838) — Welleck et al., 2024 — survey that frames self-consistency as MBR and organizes generate-and-select methods.
- [Evaluating Large Language Models Trained on Code](https://arxiv.org/abs/2107.03374) — Chen et al., 2021 — pass@k, its unbiased estimator and the reranking gap.
- [Self-Consistency Improves Chain of Thought Reasoning in Language Models](https://arxiv.org/abs/2203.11171) — Wang et al., 2022/2023 — majority vote over sampled reasoning paths.
- [Let's Verify Step by Step](https://arxiv.org/abs/2305.20050) — Lightman et al., 2023 — process versus outcome reward models for selection.
- [Large Language Models Cannot Self-Correct Reasoning Yet](https://arxiv.org/abs/2310.01798) — Huang et al., 2023/2024 — why refinement without external feedback can hurt.
- [Thinking Fast and Slow with Deep Learning and Tree Search](https://arxiv.org/abs/1705.08439) — Anthony, Tian and Barber, 2017 — Expert Iteration: search as expert, network as apprentice.
- [Mastering Chess and Shogi by Self-Play with a General Reinforcement Learning Algorithm](https://arxiv.org/abs/1712.01815) — Silver et al., 2017 (Science 2018) — AlphaZero's PUCT search and policy/value loss.
- [Does Reinforcement Learning Really Incentivize Reasoning Capacity in LLMs Beyond the Base Model?](https://arxiv.org/abs/2504.13837) — Yue et al., 2025 — RL sharpens pass@1 and can shrink pass@k.

### From the lectures

- [Scaling Test-Time Compute for Agentic Coding](https://arxiv.org/abs/2604.16529) — Kim et al. (with Fried), 2026 — trajectory summaries, Recursive Tournament Voting and summary reuse (L20).
- [Rethinking Thinking Tokens: LLMs as Improvement Operators](https://arxiv.org/abs/2510.01123) — Madaan et al., 2025 — Parallel-Distill-Refine with a bounded workspace (L20).
- [Meta-Harness: End-to-End Optimization of Model Harnesses](https://arxiv.org/abs/2603.28052) — Lee et al., 2026 — searching over harness code with full access to past traces (L20).
- [WHALE: A Simple Recipe for Joint Harness-Weight Optimization](https://arxiv.org/abs/2609.00196) — Kim et al., 2026 — alternating weight training and harness search (L20).
- [Tree of Thoughts: Deliberate Problem Solving with Large Language Models](https://arxiv.org/abs/2305.10601) — Yao et al., NeurIPS 2023 — thought generation, evaluation and traversal as separate choices (L21).
- [Language Agent Tree Search Unifies Reasoning Acting and Planning in Language Models](https://arxiv.org/abs/2310.04406) — Zhou et al., ICML 2024 — MCTS with environment feedback and reflection (L21).
- [Tree Search for Language Model Agents](https://arxiv.org/abs/2407.01476) — Koh, McAleer, Fried and Salakhutdinov, 2024 / TMLR 2025 — best-first search over real browser states with reset and replay (L21, L7).
- [Is Your LLM Secretly a World Model of the Internet? Model-Based Planning for Web Agents](https://arxiv.org/abs/2411.06559) — Gu et al., 2024 — WebDreamer and the imagined-horizon result (L21).
- [Thinking vs. Doing: Agents that Reason by Scaling Test-Time Interaction](https://arxiv.org/abs/2506.07976) — Shen et al., NeurIPS 2025 — acting more beats thinking more at matched compute (L5).
- [τ-bench: A Benchmark for Tool-Agent-User Interaction in Real-World Domains](https://arxiv.org/abs/2406.12045) — Yao, Shinn, Razavi and Narasimhan, 2024 — introduces pass^k (L22).

### Tutorials, docs and courses

- [Scaling Test-Time Compute for Longer Thinking in LLMs](https://huggingface.co/learn/cookbook/search_and_learn) — Hugging Face Open-Source AI Cookbook — runnable best-of-N, beam search and DVTS with a small model and a process reward model.
- [Scaling test-time compute (blog post Space)](https://huggingface.co/spaces/HuggingFaceH4/blogpost-scaling-test-time-compute) — Hugging Face H4 — reproduces compute-optimal search on open models, linked from the cookbook.
- [Why We Think](https://lilianweng.github.io/posts/2025-05-01-thinking/) — Lilian Weng, 2025 — readable overview of parallel sampling versus sequential revision and how test-time compute relates to training.

---

## Related

- Course index: [[CMU 11-768 AI Agents - Course Index]]
- Lecture: [[L05 - Planning and Task Decomposition]]
- Lecture: [[L06 - Coding Agents]]
- Lecture: [[L09 - RL Foundations]]
- Lecture: [[L11 - Advanced RL]]
- Lecture: [[L18 - Multi-agent Systems]]
- Lecture: [[L20 - Search over Trajectories]]
- Lecture: [[L21 - Search and Planning]]
- Lecture: [[L22 - How to Trust Your AI Agents]]
- Topic deep dive: [[T05 - Planning, Task Decomposition and Multi-Agent Systems]]
- Topic deep dive: [[T09 - Evaluating Agents - Benchmarks, Verifiers and Metrics]]
- Topic deep dive: [[T12 - Rewards, Verifiers and Reward Hacking]]

[[T15 - Human-Agent Interaction and Agents for Real-World Work|← T15]] · [[CMU 11-768 AI Agents - Course Index|Course index]]
