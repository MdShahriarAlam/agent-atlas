// What each symbol in a formula means, in plain words. VARS[lesson id][step short] is one string of
// "symbol = meaning" entries separated by " | ". It is shown under the step's first formula, in the text view
// and on the formula sheet. Write a subscript as x_t; it is drawn as a real subscript.
// scripts/check-lessons.js checks that every entry points at a step that has a formula.
window.VARS = {
  l01: {
    Predict: "z_v = the model's raw score for token v | T = temperature: a low value sharpens the choice, a high value flattens it | u = runs over every token the model knows | exp = e raised to that power, which makes every score positive",
    Think: "x = the prompt | y_t = the token written at position t | y_<t = every token written before position t | Π_t = multiply the terms for every position t",
    Call: "L⁺ = the loss on the text that follows when the call and its result are kept | L⁻ = the best loss achievable without the result | τ = how much the result has to help before the call is kept",
    Cost: "n = number of steps in the run | P = tokens in the fixed start of the prompt | d = tokens each step adds to the history",
    Train: "m_t = 1 for a token the assistant wrote, 0 for any other | y_t = the token at position t | τ = one whole run | R(τ) = the reward that run earned | π = the policy: the model seen as a chooser of actions | ∇ = the direction in which to change the weights | E = the average over many runs",
  },
  l02: {
    Why: "p₁ = chance of success with the tool | p₀ = chance of success without it | V = what getting the task right is worth | C = cost of making the call in time and money | q = chance the call does harm | H = cost of that harm",
    Mask: "z_t = the model's raw score for token t | m_t = 1 if the grammar allows token t here, 0 if not | p'(t) = the probability of token t after masking | u = runs over every token",
  },
  l03: {
    Growth: "P = tokens in the fixed prefix (instructions and tools) | Δ = new tokens each step adds | t = the step number | T = total steps in the run | Σ = add up over all steps",
    'KV size': "2 = one key and one value are stored per token | layers = how many layers the model has | KV heads = attention heads that keep their own cache entry | head dim = numbers stored per head | bytes per value = 2 for 16-bit numbers",
    'Delta rule': "S = the fixed-size memory | k = the key being written | v = the value to store under it | v̂ = what the memory currently returns for that key | e = the error between the two | β = how strongly to correct",
    Compact: "H_t = the full history at step t | ŝ_t = the compacted version of it | A_future = the actions still to come | C = the compaction procedure | B = the token budget it must fit in",
    Drift: "ŝ_k = the summary after k compactions | R_k = the recent turns since the last one | ⊕ = joined together | C = the compaction procedure",
  },
  l04: {
    AWM: "SR_t = success rate over the first t tasks | s_t+1 = 1 if task t + 1 succeeded, 0 if not",
    Retrieve: "p = share of candidate memories that are actually useful | a = accuracy of the judge that decides what to admit",
    Train: "R₁ = reward given to the first task's attempt | r₁ = 1 if the first task itself succeeded | 𝟙[…] = 1 if the statement in brackets is true, 0 if not",
  },
  l05: {
    STRIPS: "s_t = the state at step t: the set of facts that are true | a_t = the action taken | del(a) = facts the action makes false | add(a) = facts it makes true | pre(a) = facts that must already be true | ⊆ = is contained in",
    Horizon: "p = chance one step goes right | H = number of steps | H₅₀ = the number of steps at which overall success falls to one half",
  },
  l06: {
    Execute: "n = samples drawn for each problem | c = how many of those were correct | k = attempts you are allowed | C(n, k) = the number of ways to choose k things from n | E = average over all problems",
    'World model': "c_pred = cost of predicting the result | c_exec = cost of actually running the code | q = chance the prediction is wrong | L = cost of acting on a wrong prediction",
  },
  l07: {
    Judges: "m = the success rate the judge reports | s = the true success rate | TPR = share of real successes the judge passes | FPR = share of real failures the judge passes anyway",
    VLM: "a_t = the action at step t | π_θ = the policy: the model with weights θ | g = the goal | o_t = the observation (a screenshot) at step t | ~ = is sampled from",
    Speed: "T_task = total time for the task | N_turns = number of model calls | t_turn = seconds per call",
  },
  l08: {
    Mask: "L(θ) = the loss, as a function of the weights θ | x_t = the token at position t | x_<t = all tokens before it | m_t = 1 if this token should be learned, 0 if not | p_θ = the probability the model gives",
  },
  l09: {
    SFT: "π_θ = the policy: the model with weights θ | a*_t = the action the demonstration took at step t | h_1:t = the history up to step t",
    Objective: "h_t = the history so far | o_t = what the agent observed at step t | a_t = the action it took | τ = one whole attempt | R(τ) = that attempt's reward | J(θ) = the expected reward: the average over many attempts | ~ = is sampled from",
    ReST: "τ: R(τ)=1 = only the attempts that succeeded | a_t = the action at step t | h_t = the history before it",
    'No backprop': "p_θ(τ) = how likely the policy is to produce attempt τ on this task | R(τ) = the reward observed for it, a plain number | Σ_τ = add up over every possible attempt",
    Gradient: "∇J = the direction that raises expected reward | p_θ(τ) = how likely the policy is to produce attempt τ | R(τ) = that attempt's reward | E = average over sampled attempts",
    Loss: "u_t = token t of the attempt | m_t = 1 for tokens the policy itself sampled | R(τ) = the attempt's reward, used as a weight",
    Advantage: "Q(h, a) = expected reward after taking action a in situation h | V(h) = expected reward from h on average | A(h, a) = how much better a is than average | b(h_t) = a baseline subtracted from the reward",
    Credit: "R_t = reward-to-go: everything earned after step t | r_t' = the reward at a later step t' | T = the last step",
    GRPO: "Â_j = the advantage given to attempt j | R(τ_j) = that attempt's reward | R̄ = the average reward in its group | σ_R = how spread out the group's rewards are",
  },
  l10: {
    Rubrics: "S = the final score, from 0 to 1 | w_i = how much rubric item i counts | b_i = 1 if the answer satisfies item i, 0 if not",
    Dense: "q = the query | d⁺ = a passage that is relevant | d⁻ = a passage that is not | s(q, d) = how similar the retriever says they are | L = the loss the retriever is trained to reduce",
  },
  l11: {
    Setup: "R(τ) = reward of the whole attempt τ | a_t = action at step t | h_t = history before it | π_θ = the policy being trained",
    Critic: "V_φ = the critic, a second model with its own weights φ | h_t = the history at step t | R_t = the reward actually earned from there on | E_t = average over steps",
    'TD + GAE': "δ_t = the surprise at step t: how much better or worse things look now | r_t+1 = reward received at the next step | V(h) = the critic's estimate for situation h | γ = discount: how much later rewards count | λ = how far to trust the critic (0) versus the real outcome (1) | Â_t = the advantage used for training",
    Importance: "π_θ = the policy being trained now | μ = the older policy that produced the sample | a = the action taken | h = the history | R(a) = its reward",
    Clip: "ρ_t = how much more likely the current policy is to take this action than the old one was | c_t = ρ_t limited to a safe range | Â_t = the advantage | sg = treat as a constant: no gradient flows through it",
    KL: "J_policy = the reward objective | D_KL = how far the policy has moved from the reference | π_ref = a fixed copy of the starting model | β = how strongly to hold it near the reference | H = entropy: how spread out its choices are | α = how much to reward that spread",
    Teacher: "π_θ = the student being trained | q = the teacher's choice in the same situation | h = a situation the student itself reached | d_μ = the situations the student visits | KL = how far apart the two choices are",
  },
  l12: {
    'KV cache': "L = number of layers (32) | H_kv = heads that keep a cache entry (8) | d_head = numbers stored per head (128) | bytes = 2 for 16-bit numbers",
  },
  l13: {
    Alerts: "r = share of actions that are really unsafe | TPR = share of unsafe actions the monitor flags | FPR = share of safe actions it flags by mistake | precision = share of alerts that are real",
  },
  l14: {
    Condense: "C_t = what the model is shown at step t | e_i = event number i | k = how many early events are kept exact | r = how many recent events are kept exact | sum(…) = a summary of the events in between",
  },
  l15: {
    Reversal: "T = the set of tasks | n_t = how many runs task t had | r_t,i = the reward of run i on task t | macro = average the tasks' averages, so every task counts equally",
    Hodoscope: "x = a kind of behaviour | p̂_g(x) = how common it is in group g | ¬g = every other group | Δ_g(x) = how much more common it is in g",
  },
  l17: {
    Rubrics: "x = the task | y = the deliverable being graded | r_k = rubric item k | w_k = how much that item counts | Judge = 1 if the deliverable satisfies the item, 0 if not",
  },
  l18: {
    PPP: "R_Prod = reward for getting the task done | R_Proact = reward for asking useful questions at the right time | R_Pers = reward for following this user's preferences",
  },
  l19: {
    PULSE: "Y_i = a real user rating (there are n) | f(X) = the rating a model predicts for a session | N = sessions with no rating | X̃_j = one of those unrated sessions | λ_c = how much to trust the predictions | μ̂_c = the estimated average satisfaction",
  },
  l20: {
    'pass@k': "p = chance one attempt is correct | k = number of attempts | pass@k = chance at least one of them is correct",
    Vote: "x = the question | z = one line of reasoning | a = a final answer | a^(i) = the answer from sample i | argmax = pick the answer with the largest total",
    Cap: "p = chance an attempt is correct | q = chance the verifier accepts a correct attempt | r = chance it accepts a wrong one | P_∞ = the accuracy you approach as attempts grow",
  },
  l21: {
    PUCT: "s = the current position | a = a possible move | Q(s, a) = average result so far after that move | P(s, a) = how promising the policy thought it before searching | N(s) = visits to this position | N(s, a) = visits to that move | c = how much to favour exploring",
    AlphaZero: "z = how the game actually ended | v_θ(s) = the network's prediction of that | π_search = the share of search visits each move received | p_θ = the network's own move probabilities",
    Recap: "T_parallel = elapsed time with parallel workers | t_i = time of one task on a path | max_paths = the longest chain of dependent tasks | T_coord = time spent planning, handing off and merging",
  },
  l22: {
    'Rung 4': "p = chance one run succeeds | k = number of runs | pass@k = at least one of k succeeds | pass^k = all k succeed | E = average over tasks",
  },
  t01: {
    Permit: "c = the call being proposed | D-rule = a rule that denies | Q-rule = a rule that asks a person | W-rule = a rule that allows | g₀ = the default decision, chosen by how risky the call is",
    Growth: "I_t = tokens read on step t | P = tokens in the fixed prefix | Δ = new tokens per step | T = total steps",
    Cache: "F = tokens paid at full price | C = tokens read from the cache at a tenth of the price | P = prefix tokens | Δ = new tokens per step | T = total steps",
    Parallel: "k = number of tool calls | g = seconds for one model generation | τᵢ = seconds tool i takes | max = only the slowest tool counts when they run together",
    Recover: "p = chance a step goes right | r = share of errors the agent repairs | p' = chance a step ends up right after repair | w_n = wait before retry n | b = the base wait | U(0.5, 1) = a random factor, so retries do not all arrive together",
  },
  t02: {
    Reach: "r = one run of the agent | C(r) = the credentials that run can get hold of | P(c) = the (resource, action) pairs credential c permits | ttl = how long the credential lasts | ∪ = everything in any of them",
  },
  t03: {
    Condenser: "C_t = what the model sees at step t | e_i = event number i | k = early events kept exact | r = recent events kept exact",
  },
  t04: {
    Why: "C(T) = tokens read over T calls | P = prefix tokens | Δ = new tokens per call | M = tokens of memory retrieved per call | W = tokens of working state kept",
    Score: "rec = recency: fades the longer a memory goes unread | imp = importance, rated 1 to 10 when it was written | rel = relevance: similarity between the query and the memory | e_q, e_i = embeddings of the query and of memory i | norm = rescaled to run from 0 to 1",
  },
  t05: {
    Tokens: "n = number of steps | P = prompt tokens | a = tokens in one action | o = tokens in one observation",
    Cost: "N = number of workers | B = tokens in the brief each worker is given | w = tokens of work per worker | R = rounds the manager runs | r = tokens in one report (and, for debate, the number of rounds) | n = agents debating | ℓ = length of one message",
    'team@k': "p = chance one agent succeeds | ρ = how strongly the two agents' failures go together (0 independent, 1 identical)",
    Breadth: "p = chance one attempt is correct | k = number of attempts",
  },
  t07: {
    Frames: "W, H = width and height of the real screen | E = the longest edge the model accepts | P = the most pixels it accepts | s = the scale the screenshot is shrunk by | x̂ = the coordinate the model gives | x_screen = where that is on the real screen",
    Noise: "w, h = width and height of the target | σ = typical size of the click error, in pixels | erf = a standard curve that turns a distance into a probability",
    Cost: "N = number of steps | S = tokens in the fixed prefix | k = screenshots kept in view | I = tokens per screenshot | h = tokens of text kept per past step",
    Gate: "FPR = share of safe actions the gate stops by mistake | N = number of actions in the task",
  },
  t08: {
    BM25: "t = one word of the query | IDF(t) = how rare that word is across all documents | f = how many times it appears in this document | k₁ = how quickly extra repeats stop counting | b = how much to correct for document length | |d| = this document's length | avgdl = the average document length",
    Dense: "q = the query | d⁺ = the relevant passage | d⁻_j = irrelevant passage j | s = the similarity score | p⁺, p⁻_j = the probability the model currently gives each",
    FACT: "C = all the citations in the report | supported = those whose source really backs the claim",
    'O(T²)': "P = fixed prompt tokens | a = tokens added per turn | T = number of turns",
  },
  t09: {
    Calibrate: "q_J, q_H = share of items the judge and the human each pass | P_o = how often they agree | P_e = how often they would agree by chance | κ = agreement beyond chance | q = the pass rate the judge reports | ŝ = the corrected success rate",
    'pass@k': "n = runs made per task | c = how many succeeded | k = attempts allowed | C(n, k) = ways to choose k from n",
    'pass^k': "n = runs made per task | c = how many succeeded | k = runs that must all succeed",
    Repeats: "p̂ = the measured success rate | n = number of tasks | K = runs per task | σ_b² = how much tasks differ from each other | σ_w² = how much one task varies between runs",
    'Sample size': "n = tasks needed per agent | Δ = the gap you want to detect | p = the success rate | z = standard values from the normal curve for your chosen confidence and power",
  },
  t10: {
    Normalise: "Z = what the total is divided by | i = which run | t = which position in it | m_i,t = 1 if that token is trained on | x_i,t = the token itself",
    'KL view': "p_data = how the recorded runs behave | p_θ = how the model behaves | H = how unpredictable the data is, which training cannot change | KL = the gap between the two, which it can",
    Mask: "(a, b) = where token i starts and ends in the text | (s, e) = where an assistant message starts and ends",
    Compute: "N_params = number of weights | D_tokens = tokens trained on, masked or not | C_attn = extra cost of attention on long sequences",
    DAgger: "J = expected cost of the policy | π* = the expert | T = number of steps | ε = chance of deviating from the expert at each step | u = cost of recovering from one mistake",
  },
  t11: {
    Baseline: "b = a constant subtracted from every reward | R = the reward | g = the gradient of the log-probability of what was sampled | b* = the best constant to use | E = average",
    GAE: "δ_t = the surprise at step t | γ = discount on later rewards | λ = how much to blend long look-aheads with short ones | n = how many steps to look ahead | Â = the advantage estimate",
    Surrogate: "ρ_t(θ) = current probability of the token divided by its probability when sampled | μ = the policy that sampled | Â_t = the advantage | u_t = the token at position t",
  },
  t12: {
    Shaping: "F = the extra reward added | Φ(s) = a number saying how promising state s is | s′ = the state after the step | γ = discount on later rewards",
  },
  t13: {
    Reducers: "s_k = the stored value under key k | u_k = an update written to that key | ⊕_k = the rule for combining them | dom(u) = the keys this update touches",
    'Crash cost': "d = how long the node runs | C = time one checkpoint takes | M = average time between failures | τ* = the best gap between checkpoints",
    Retries: "w_k = wait before attempt k | w_0 = the first wait | b = how fast waits grow | J_k = random jitter | p = chance one attempt fails | n = attempts allowed",
    Traces: "n_s^in, n_s^out = tokens read and written in span s | π^in, π^out = price per token read and written | L(s) = time span s takes | t_self = its own time, apart from its children",
    Averages: "r_t,i = reward of run i on task t | n_t = number of runs of task t | |T| = number of tasks",
    Rare: "q = share of runs that show the behaviour | δ = chance of missing it you will accept | k = runs you must read",
    Alerts: "π = share of actions that are unsafe | R = share of unsafe actions flagged | F = share of safe actions flagged",
    Trees: "W = total work | w_v = work in node v | S = speed-up over one agent | L_a = how long agent a was alive | ω = share of all agent time spent waiting",
  },
  t14: {
    Labels: "L(v) = the label on value v | T = trusted | U = untrusted | ⊔ = the less trusted of the labels | Ctrl(t) = arguments that decide what tool t does | Data(t) = arguments that are only content | C(sink) = the least trusted label the destination accepts",
    Mediation: "Δt = delay added per call | ℓ_r, ℓ_m, ℓ_h = time for a rule check, a model check and a person | q_m, q_h = share of calls sent to the model check and to a person",
    Token: "scope_issued = what the token handed out allows | scope_user = what the user may do | scope_task = what this kind of task needs | ∩ = only what is in both",
    Precision: "r = share of decisions that are really unsafe | TPR = share of unsafe ones flagged | FPR = share of safe ones flagged",
  },
  t15: {
    Horizon: "t = how long the task takes a person | h₅₀ = task length the agent completes half the time | β = how sharply success falls as tasks lengthen | σ = a curve that squashes any number into a probability | q = the reliability you require | h_q = task length completed with that reliability",
    Rubric: "y = the deliverable | w_k = points for item k (negative for a must-not) | J_k(y) = 1 if the deliverable satisfies item k",
    'Judge flip': "s = the true success rate | m = the rate the judge reports | TPR = share of real successes it passes | FPR = share of real failures it passes | ŝ = the corrected rate",
    'Watch?': "p = chance the agent succeeds alone | c = minutes to check afterwards | r = minutes to redo it yourself | w = minutes spent watching | i = minutes to step in | q = chance stepping in rescues the run",
    Gate: "b = share of actions that are unsafe | TPR = share of unsafe ones the gate catches | FPR = share of safe ones it stops | n = actions per run",
    Cost: "c_a = what the agent run costs | W = the hourly wage | t_r = hours to review its work | t_h = hours to do the task by hand | a = share of its work that is accepted",
    Zones: "E_j = number of people employed in occupation j | D_j = how much workers want the task automated | C_j = how capable AI is at it",
    Simulators: "θ = the agent's weights | S = one simulated user | P = the population simulators are drawn from | τ = one conversation | R(τ) = its reward",
    PULSE: "Ȳ_labelled = average of the real ratings | f̄ = average predicted rating, on unlabelled and on labelled sessions | λ = how much to trust the predictions",
  },
  t16: {
    'pass@k': "p = chance one attempt is correct | k = number of attempts",
    Ceiling: "p = chance an attempt is correct | q = chance the verifier accepts a correct attempt | r = chance it accepts a wrong one | P_∞ = accuracy as attempts grow without limit | a = chance any one attempt is accepted | k = cap on attempts | P_k = accuracy with that cap",
    Vote: "π_0 = share of samples giving the correct answer | π_1 = share giving the most popular wrong one | X_0, X_1 = votes each receives | N = number of votes",
    PUCT: "s = the current position | a = a possible action | Q(s,a) = average result so far after it | P(s,a) = how promising the policy rated it beforehand | N(s) = visits to this position | N(s,a) = visits to that action | c = how much to favour exploring",
    Split: "W = total work | P = number of workers | S = the longest chain of dependent tasks | T_coord = time spent coordinating | makespan = elapsed time from start to finish",
  },
};
