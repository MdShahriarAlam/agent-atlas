// Removes source attribution from the course notes: the course code and semester, lecturer names and
// affiliations, slide file names, photo credits and "Source:" lines. Used by build-notes.js, which applies it
// to every note each time it runs, so a fresh copy of the notes from Obsidian comes out clean too.
// Citations of papers ("Koh et al., 2024", "(Zhu, Gandhi & Neubig)") are references, not attribution, and stay.

const SPEAKERS = ['Daniel Fried', 'Graham Neubig', 'Jing Yu \\(JY\\) Koh', 'Jing Yu Koh', 'JY Koh', 'Yueqi Song', 'Akari Asai', 'Apurva Gandhi',
  'Zora Wang', 'Saujas Vaduguru', 'Valerie Chen', 'Karthik Narasimhan', 'Eric Wallace',
  // surnames alone, as in "L3 (Neubig)"; only removed inside a parenthesis, never from running text
  'Fried', 'Neubig', 'Koh', 'Asai', 'Gandhi', 'Vaduguru', 'Narasimhan'];
const NOT_A_TITLE = ['CMU Language Technologies Institute', 'Language Technologies Institute', 'Carnegie Mellon University', 'Stanford University',
  'Princeton University', 'CMU LTI', 'CMU', 'Stanford', 'Princeton', 'guest lecture', 'guest', 'the lecturer',
  '\\d{1,2} (?:Sep|September|Oct|October|Nov|November|Dec|December) 2026'];
const ANY = `(?:${[...SPEAKERS, ...NOT_A_TITLE].join('|')})`;
const ITEM = new RegExp(`(^|[,;]\\s*)${ANY}(?:\\s+and\\s+${ANY})*(?=\\s*(?:[,;]|$))`, 'g');
// co-authors who appear next to a lecturer in paper citations: a parenthesis naming any of them is a citation
const COAUTHORS = /\b(?:Salakhutdinov|McAleer|Chakraborty|Kumar|Talwalkar|Brennan|Kulkarni|Barzilay|Jang|Zhu|Geng|Yin|Wang)\b(?! et al)/;
const DATE = /\d{1,2} (?:Sep|September|Oct|October|Nov|November|Dec|December) 2026/g;
const SPEAKER = new RegExp(`(?:^|[,;]\\s*)(?:${SPEAKERS.join('|')})(?:\\s+and\\s+(?:${SPEAKERS.join('|')}))*\\s*(?:[,;]|$)`);

// "L3 (Neubig)" → "L3"; "L15 (Orchestration and monitoring, Fried)" → "L15 (Orchestration and monitoring)";
// "L19 (Valerie Chen, Stanford, guest, 10 Nov 2026)" → "L19". A parenthesis that reads like a citation
// (a year on its own, "et al.", "&", or several bare surnames) is left alone.
function parens(text) {
  return text.replace(/ ?\(([^()\n]*)\)/g, (whole, inner) => {
    if (!SPEAKER.test(inner)) return whole;
    // a citation: a year (other than a lecture date), a venue, "et al.", "&", or a co-author
    if (/\b(19|20)\d\d\b|arXiv|et al|&/.test(inner.replace(DATE, '')) || COAUTHORS.test(inner.replace(/Zora Wang/g, ''))) return whole;
    const left = inner.replace(ITEM, '$1').replace(/^[,;\s]+|[,;\s]+$/g, '').replace(/\s*([,;])\s*[,;]\s*/g, '$1 ');
    return left ? `${whole.startsWith(' ') ? ' ' : ''}(${left})` : '';
  });
}

// Exact sentences, one per occurrence in the notes. Each pair is [text found, replacement].
const EXACT = [
  // course index
  ['# CMU 11-768 AI Agents (Fall 2026) — Course Index', '# AI Agents — Course Index'],
  ['Map of content for the CMU 11-768 *AI Agents* study notes', 'Map of content for the *AI Agents* study notes'],
  // lecture overviews
  ["Graham Neubig's lecture treats", 'The lecture treats'],
  ['Daniel Fried builds this idea up in steps', 'The lecture builds this idea up in steps'], ['He starts from the SFT loss', 'It starts from the SFT loss'],
  ['Graham Neubig builds every idea', 'The lecture builds every idea'],
  ['Daniel Fried builds this in four steps', 'The lecture builds this in four steps'],
  ['Karthik Narasimhan (Princeton) builds this argument', 'The lecture builds this argument'],
  ['Valerie Chen (Stanford) builds this claim', 'The lecture builds this claim'], ['each backed by her own 2025–2026 papers', "each backed by the speaker's own 2025–2026 papers"],
  ['This guest lecture by Akari Asai (CMU LTI; co-author of OpenScholar, DR Tulu and AgentIR) is organised', 'This lecture is organised'],
  ['The guest lecture by Jing Yu Koh (15 Sep 2026) walks', 'The lecture walks'],
  ['this guest lecture by Jing Yu (JY) Koh (CMU) keeps', 'this lecture keeps'],
  ['The lecture, given by Saujas Vaduguru (CMU) as "Interaction 1", walks', 'The lecture ("Interaction 1") walks'],
  ['Zora Wang (CMU; first author of Agent Workflow Memory, which L4 covered) organises the talk', 'The talk is organised'],
  ["workflow induction (AWM) is Zora Wang's own earlier work", "workflow induction (AWM) is the speaker's own earlier work"],
  ["Agent Workflow Memory, Zora Wang's earlier work covered in L4,", 'Agent Workflow Memory, covered in L4,'],
  // L1 examples and slides
  ['A demo by Jing Yu Koh (2024) shows', 'A 2024 demo shows'],
  ["Graham Neubig's OpenHands demo shows", 'An OpenHands demo shows'],
  ["**Slide 5 — Jing Yu Koh · multimodal GUI-agent demo · 2024.** A video frame with Koh's photo at top left.", '**Slide 5 — Multimodal GUI-agent demo · 2024.** A video frame.'],
  ['A YouTube embed of Graham Neubig demonstrating OpenHands.', 'A YouTube embed demonstrating OpenHands.'],
  [/\*\*Slide 7 — Meet the teaching team\.\*\*[^\n]*/, '**Slide 7 — Meet the teaching team.** The course instructors and teaching assistants, and a contact address.'],
  // credits on slides
  ['; slides credit Zora Wang', ''], [' A photo credits Zora Wang (first author of AWM and ASI).', ''], ['; photo credit Zora Wang', ''],
  ['The lecture (with a nod to Graham Neubig) warns', 'The lecture warns'],
  ['; credited to Apurva Gandhi', ''], ['; Lawrence Jang and Jing Yu Koh)', ')'],
  ['Tab: none; a photo of Graham Neubig in the corner.', 'Tab: none.'], ['; photo credit Apurva Gandhi.', '.'],
  [' Photos credit Lawrence Jang and Jing Yu Koh.', ''], [' Photo credit Jing Yu Koh.', ''],
  ["(Neubig's critique, slide 21)", '(the critique on slide 21)'],
  ['(Neubig is an author, so this is partly self-critique)', '(the lecturer is an author, so this is partly self-critique)'],
  ['; by Gandhi, the lecturer, with Chakraborty, Wang, Kumar and Neubig', '; by Gandhi, Chakraborty, Wang, Kumar and Neubig'],
  [/, co-authored by Fried\)/g, ')'],
  // the guest lecture between L15 and L17
  [/guest lecture by Eric Wallace/g, 'guest lecture'], ['a guest lecture on safety by Eric Wallace', 'a guest lecture on safety'],
  ['Safety · Eric Wallace (guest lecture)', 'Safety (guest lecture)'],
  // who gave L21
  ['is a guest lecture by Jing Yu Koh, who also gave L7.', 'is a guest lecture by the speaker who gave L7.'],
  ['L21 (Jing Yu Koh, guest; also the L7 speaker and a MACU author)', 'L21 (a guest lecture by the L7 speaker)'],
  // the one-search example used the lecturer's own office
  ['"What is Akari Asai\'s office number at CMU?" has a single authoritative source (the CMU LTI faculty profile). One search retrieves it and the LM copies the answer: GHC 5507.',
    '"What is a professor\'s office number?" has a single authoritative source (the department\'s faculty page). One search retrieves it and the LM copies the answer: room 5507.'],
  ['"What is Akari Asai\'s office number at CMU?" needs one search and one span (GHC 5507).', '"What is a professor\'s office number?" needs one search and one span (room 5507).'],
  // course code on slides and materials
  ['Footer: "11-768 · GUI Agents"', 'Footer: "GUI Agents"'], ['Title slide for 11-768 AI Agents, "Safety" section', 'Title slide for the "Safety" section'],
  [' — 11-768 course materials —', ' — course materials —'],
  // title slides
  [', Daniel Fried and Graham Neubig, CMU Language Technologies Institute, 11-768 AI Agents.', '.'],
  ['"How models turn token predictions into actions", Graham Neubig, CMU Language Technologies Institute.', '"How models turn token predictions into actions".'],
  [', Graham Neubig, Language Technologies Institute, Carnegie Mellon University.', '.'],
  [', Daniel Fried, 11-768 AI Agents, CMU Language Technologies Institute.', '.'],
  [' Daniel Fried, CMU Language Technologies Institute, 11-768 AI Agents.', ''],
  ['"From code completion to software engineering", Graham Neubig, CMU Language Technologies Institute.', '"From code completion to software engineering".'],
  ['"Computer Use Agents", JY Koh (Jing Yu Koh), 11-768: AI Agents, 15 Sep 2026, with the CMU logo.', '"Computer Use Agents".'],
  [' Yueqi Song, CMU Language Technologies Institute; labelled 11-768 · AI Agents | Training 1,', ' labelled Training 1,'],
  [', Apurva Gandhi, CMU Language Technologies Institute, 11-768 AI Agents.', '.'],
  [', Carnegie Mellon University, Language Technologies Institute, with', ', with'],
  [/("Frameworks 2 · October 20, 2026,") Daniel Fried, 11-768 AI Agents, CMU Language Technologies Institute\./, '$1.'],
  ['Title slide: Zora Wang, Carnegie Mellon University, with', 'Title slide, with'],
  [', Saujas Vaduguru, Carnegie Mellon University, Language Technologies Institute.', '.'],
  [', Valerie Chen, Stanford University (valchen@stanford.edu, valeriechen.github.io).', '.'],
  ['Title slide: Lecture 20, 12 November 2026, Daniel Fried, 11-768 AI Agents, CMU Language Technologies Institute.', 'Title slide: Lecture 20.'],
  ['"Evaluation when generation is cheap", Karthik Narasimhan, Princeton University.', '"Evaluation when generation is cheap".'],
  // credits and mentions left in running text
  ["the benchmark behind Jing Yu Koh's Yelp demo.", 'the benchmark behind the Yelp demo.'],
  [/Graham Neubig's early frontend/g, 'an early frontend'],
  ["(Vijayvargiya et al., with CMU's Graham Neubig and Maarten Sap)", '(Vijayvargiya et al.)'],
  // reading-list entries that point at the lecture slides themselves
  [/^- [^\n]*\(L\d+ slides\) — [^\n]*CMU 11-768[^\n]*\r?\n/gm, ''],
  // Obsidian housekeeping in the course index that names the course in tags and image file names
  [/^- Tags: `#cmu-ai-agents`[^\n]*\r?\n/m, ''], [/^- Diagrams live in `\/images\/` as `cmu-ai-agents-\*\.png`\.\r?\n/m, ''],
  // frontmatter aliases that name the course
  [/"CMU (?:L|T)\d+", |"11-768 Lecture \d+", |"CMU 11-768", /g, ''],
];

const LINES = [
  [/^source: .*\r?\n/m, ''],                                                                   // frontmatter source field
  [/^(> \[!\w+\]) CMU 11-768 AI Agents \(Fall 2026\) · (?:(Lecture \d+) · .+|(Topic deep dive))$/m, (m, a, b, c) => `${a} ${b || c}`], // callout title: keep "Lecture 7"
  [/^> \*\*Source:\*\*.*\r?\n/m, ''],                                                          // "Source: lecture slides …" line
  [/^.*11-768 AI Agents, Fall 2026 · .*source slides: .+\r?\n\r?\n/m, ''],                     // lecture byline (speaker, date, slide file)
  [/^Deep dive · draws on lectures .+ · 11-768 AI Agents, Fall 2026\r?\n\r?\n/m, ''],           // topic byline (repeats "Draws on")
  [/^- \[Lecture \d+: [^\]]*\(slides\)\]\(https:\/\/cmu-agents\.vercel\.app\/slides\/[^)]*\)[^\n]*\r?\n/gm, ''], // links to the lecture slide files
  [/^(\*\*Slide 1 — [^*]+\.\*\*) Title slide: [^\n]*?, 11-768 AI Agents, Fall 2026, CMU logo\./m, '$1 Title slide.'],
  // the course index's lecture table: drop its Speaker column (the header row, the divider and every lecture row)
  [/^\| # \| Lecture \| Speaker \|[^\n]*\n(?:\|[^\n]*\n)+/m, table => table.replace(/^(\|[^|\n]*\|(?:[^|\n]|\\\|)*?(?<!\\)\|)(?:[^|\n]|\\\|)*?(?<!\\)\|/gm, '$1')],
  // links to the course index, which is renamed "Course Index"
  [/\[\[CMU 11-768 AI Agents - Course Index/g, '[[Course Index'],
];

module.exports = function clean(text) {
  for (const [from, to] of [...LINES, ...EXACT]) text = typeof from === 'string' ? text.split(from).join(to) : text.replace(from, to);
  // "**L1 · What are agents? (Fried, Neubig).**" loses its parenthesis: do not leave "?." behind
  return text.split('\n').map(line => {
    if (/^(tags|aliases):/.test(line)) return line;
    const out = parens(line);
    return out === line ? line : out.replace(/\?\.(\*\*)/g, '?$1');
  }).join('\n');
};
module.exports.EXACT = EXACT;
module.exports.parens = parens;
