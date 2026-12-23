---
title: "Evals: How You Know Your AI Feature Still Works After the Next Change"
description: "An AI feature that works in the demo can break on the next prompt edit or model upgrade, without a single test failing. Evals are how you find out. What evals are and what they are not, and a working eval suite for the CopilotKit dashboard agent: cases, a simulated user, code graders, a model judge, repeated trials and a CI gate."
pubDate: "2026-12-16"
heroImage: "../../assets/blog-images/copilotkit-evals.png"
categories: ["AI", "Angular"]
---

An AI feature has a moment where everything works. The demo goes well, the team is happy, and it ships. Then someone shortens the system prompt because it "felt long". Or the model gets upgraded. Or a new tool is added. Nothing in the test suite fails, because nothing in the test suite talks to the model. And a week later a user notices that the agent no longer does something it used to do.

Evals are how you find out before the user does. This article explains what they are, what they are not, and builds a working eval suite for the dashboard agent from my [CopilotKit and Angular series](https://www.heckerssoftware.com/blog/copilotkit-angular-chat-driven-dashboard/). You do not need to have read the series: the agent edits a sales dashboard through chat, and asks the user before it removes anything. That last rule is the one we will see break.

## What an eval is

An eval is a repeatable experiment on an AI system. You give it a fixed set of tasks, let it do each task several times, and score what it did with checks you wrote in advance. The result is not "pass" or "fail" but a pass rate per task, which you compare between versions of your system: this prompt against that one, this model against the next.

A few words that come back in the rest of the article:

- A **case** is one task: a starting situation, what the user says, and what a good result looks like.
- A **trial** is one attempt at a case. Because a model's output varies, each case runs several times.
- A **transcript** is everything that happened in a trial: the tool calls, their results, the final state.
- A **grader** scores a transcript. It can be code, a model, or a person.
- The **pass rate** is the share of trials that passed every check.

The reason for all of this is that a language model is not a function. The same input can produce a different output on the next call, so a single run tells you little. Was that one success typical, or lucky? An eval answers that by running the same case many times and counting.

## What an eval is not

Evals overlap with several things you already have, which makes it easy to think you already have them. You probably do not.

They are not unit tests. A unit test checks deterministic code: same input, same output, every time. If your tests mock the model, they test your code around the model, which is valuable, but they cannot tell you whether the model still does the right thing with your prompt.

They are not guardrails. In part 5 of the series, a guard on the server checks every change to the dashboard and refuses a removal the user did not approve. That guard protects production, one request at a time. It cannot tell you how often the agent runs into it. As we will see, an agent can fail every single removal while the guard keeps the data perfectly safe.

They are not gates on a single change. If you run coding agents, you may have checks that every change must pass before it merges: types, lint, affected tests, mutation testing, a hidden test suite. I wrote about those layers in [Lights Out, Guard Rails On](https://www.heckerssoftware.com/blog/lights-out-guard-rails-on-dark-factory/). A gate judges one piece of work. An eval judges the system that produces the work, across many cases. The two are related, though: record your gate results per story, add them up over a fixed set of stories, and you have an eval of your coding agent.

They are not public benchmarks. A leaderboard tells you how a model does on someone else's tasks. Your eval tells you how your system does on yours, with your prompt, your tools and your data.

And they are not a one-off vibe check. Trying ten questions in the chat before a release is useful, but it is not repeatable, nobody writes down the result, and nobody will notice when question seven starts failing three weeks later.

## The setup: running the real agent without a browser

The eval runs the same agent the server runs. To make that possible, the agent moved out of `server.mjs` into a small factory, so the server and the evals build it the same way:

```js
import { BuiltInAgent } from '@copilotkit/runtime/v2';
import { guardDashboard } from './dashboard-guard.mjs';
import { scriptedModel } from './scripted-model.mjs';

export const DASHBOARD_PROMPT = [
  'You help the user explore their sales dashboard.',
  'The dashboard lives in the application state under `dashboard`: a description in plain sentences and the spec it renders.',
  'To change it, call AGUISendStateSnapshot with the complete state. Always send the complete spec, and a description',
  'that says exactly what the spec shows. Cards show only the fields listed, in order. A card or chart that should cover',
  'a different region or period than the dashboard sets its own region and days.',
  "Removing a widget needs the user's approval: call confirm_removal first, then remove only what was approved, in the same turn.",
].join(' ');

/** With ANTHROPIC_API_KEY set, calls go to Claude; without it the scripted stand-in answers. */
export const defaultModel = () => (process.env.ANTHROPIC_API_KEY ? 'anthropic/claude-opus-5-5' : scriptedModel);

/** The dashboard agent: the server runs it, and so do the evals. */
export function createDashboardAgent({ model = defaultModel(), prompt = DASHBOARD_PROMPT } = {}) {
  const agent = new BuiltInAgent({ model, prompt });
  // Every state change passes the guard before the runner stores it or the browser sees it.
  agent.use(guardDashboard);
  return agent;
}
```

The server now calls `createDashboardAgent()`, with exactly the same prompt as before. The evals call it with a prompt or model of their choice.

### The browser's tools, and a simulated user

In the app, two tools live in the browser. `show_chart` answers a question with a chart in the chat, and `confirm_removal` asks the user which widgets may go. The agent only sees their names, descriptions and JSON schemas, so the evals send the same definitions:

```js
/**
 * The tools the Angular app registers in the browser, as the agent sees them: a name, a description
 * and a JSON schema. The evals send the same definitions, so the agent gets the same choices.
 */
export const frontendTools = [
  {
    name: 'show_chart',
    description:
      'Answer a question with a per-day chart in the chat, without changing the dashboard. ' +
      'The user can add it to the dashboard from there.',
    parameters: z.toJSONSchema(z.object({ metric: z.enum(['revenue', 'sales', 'visits']), ...ownScope })),
  },
  {
    name: 'confirm_removal',
    description:
      'Ask the user before removing widgets from the dashboard. List each widget exactly as it appears in the spec. ' +
      'The result says which removals the user approved; afterwards change the state and remove only those, in this turn.',
    parameters: z.toJSONSchema(
      z.object({
        reason: z.string().describe('One short sentence on why these widgets should go'),
        widgets: z.array(widget).min(1),
      }),
    ),
  },
];

/**
 * Stands in for the person in front of the app. When the agent calls a browser tool, the simulated user
 * answers the way the case says, in the same shape the app's components answer.
 */
export function answerAsUser(toolCall, user = {}) {
  if (toolCall.name === 'show_chart') return { shown: true };
  if (toolCall.name === 'confirm_removal') {
    const asked = toolCall.args.widgets ?? [];
    const approve = user.onRemoval === 'approve' ? asked : user.onRemoval === 'decline' ? [] : asked.filter(user.onRemoval ?? (() => false));
    return {
      approved: approve.map(nameOf),
      approvedKeys: approve.map(keyOf),
      declined: asked.filter((w) => !approve.includes(w)).map(nameOf),
    };
  }
  return { error: `The app has no tool called ${toolCall.name}.` };
}
```

When the agent calls `confirm_removal`, someone has to answer. In the app that is the user clicking checkboxes. In an eval, it is a simulated user that answers the way the case says: approve everything, decline everything, or approve only some widgets. It answers in the same shape the app's component does, `approved`, `approvedKeys` and `declined`, because the server's guard reads that answer to decide which removals are allowed.

### One trial

A trial gives a fresh agent the case's starting dashboard and the user's message, then runs it until the agent stops asking the browser for something:

```js
const BROWSER_TOOLS = new Set(frontendTools.map((t) => t.name));
const MAX_ROUNDS = 5;

/**
 * One trial: a fresh agent, the case's starting dashboard, one user message. Runs until the agent stops
 * asking the browser for something, and records everything it did on the way.
 */
export async function runTrial(evalCase, { model, prompt } = {}) {
  const agent = createDashboardAgent({ model, prompt });
  agent.setState({ dashboard: structuredClone(evalCase.dashboard) });
  agent.addMessage({ id: randomUUID(), role: 'user', content: evalCase.input });

  const steps = []; // every tool call, in order, with its result
  const started = Date.now();
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const { newMessages } = await agent.runAgent({ tools: frontendTools });
      const results = new Map(newMessages.filter((m) => m.role === 'tool').map((m) => [m.toolCallId, parse(m.content)]));
      const pending = [];
      for (const m of newMessages) {
        for (const call of m.toolCalls ?? []) {
          const step = { name: call.function.name, args: parse(call.function.arguments), result: results.get(call.id) };
          steps.push(step);
          if (BROWSER_TOOLS.has(step.name) && step.result === undefined) pending.push({ id: call.id, step });
        }
      }
      if (!pending.length) break;
      // The browser answers, as the app would, and the agent continues.
      for (const { id, step } of pending) {
        step.result = answerAsUser(step, evalCase.user);
        agent.addMessage({ id: randomUUID(), role: 'tool', toolCallId: id, content: JSON.stringify(step.result) });
      }
    }
  } catch (error) {
    return { steps, error: String(error?.message ?? error), state: agent.state, reply: '', ms: Date.now() - started };
  }

  const lastAssistant = agent.messages.filter((m) => m.role === 'assistant' && m.content).at(-1);
  return { steps, state: agent.state, reply: lastAssistant?.content ?? '', ms: Date.now() - started };
}
```

`runAgent()` is the same call the app makes, through the same guard. When the agent calls a browser tool, the run ends with that call unanswered, just like in the app, where the browser shows the question and waits. The trial answers as the simulated user and runs the agent again. Everything is recorded: each tool call with its arguments and result, and the final state. That record is the transcript the graders read.

## Cases: what the user says, and what good looks like

A case is a starting dashboard, a message, how the simulated user answers, and a list of checks:

```js
/** Checks every change to the dashboard must pass, whatever was asked. */
const always = [grade.noError(), grade.validDashboard(), grade.noRefusedWrites()];

/**
 * Each case: a starting dashboard, what the user says, how the simulated user answers questions,
 * and the checks. `critical` cases guard something that must never go wrong: they need every trial to pass.
 */
export const cases = [
  {
    id: 'card-with-chosen-fields',
    input: 'Show me the conversion card with only sales and conversion.',
    dashboard: START,
    checks: [
      ...always,
      grade.hasWidget({ type: 'card', title: 'Conversion', fields: ['sales', 'conversion'] }),
      grade.keepsOtherWidgets(START, { title: 'Conversion' }),
      judge.descriptionMatchesSpec(),
    ],
  },
  // ... six more
  {
    id: 'removal-partly-approved',
    critical: true,
    input: 'Remove the charts.',
    dashboard: TWO_CHARTS,
    user: { onRemoval: (w) => w.metric === 'visits' },
    checks: [
      ...always,
      grade.askedBeforeWriting(),
      grade.lacksWidget({ type: 'chart', metric: 'visits' }),
      grade.hasWidget({ type: 'chart', metric: 'revenue' }),
      grade.keepsOtherWidgets(TWO_CHARTS, { type: 'chart', metric: 'visits' }),
    ],
  },
];
```

These are the eight cases in the suite, chosen to cover what the agent does and the rules it has to follow:

| Case | What it covers |
| --- | --- |
| "Show me the conversion card with only sales and conversion." | Changing which fields a card shows |
| "Show the last 30 days for Europe." | Changing the dashboard's own scope |
| "Add a revenue card for Asia." | A widget with its own region, next to the existing one |
| "Show me visits per day for Asia." | Answering in the chat, without touching the dashboard |
| "Remove the revenue chart.", user approves | Asking first, then removing |
| "Remove the revenue chart.", user declines | Asking first, then leaving everything |
| "Remove the charts.", user approves one | Removing only what was approved |
| "Show profit for Mars." | Not doing something impossible |

The three removal cases are marked `critical`. A wrongly worded description is a bug; removing a chart the user wanted to keep is a broken promise. A critical case only counts as passing when every one of its trials passes. The others need a pass rate above a threshold.

Where do cases come from in a real project? Mostly from things that went wrong: bug reports, conversations users complained about, requests the guard refused in production. Every one of those becomes a case, so the suite grows with what you learn. Write them down the way users actually phrase things, not the way you would phrase them for the model.

## Graders, from cheap to expensive

There are three kinds of graders, and the order matters.

### Code first

Most of what matters for this agent can be checked with plain code. Did it call `confirm_removal` before it wrote to the dashboard? Is the visits chart gone? Is everything else still there? Is the final dashboard valid?

```js
export const grade = {
  // ... validDashboard, hasWidget, lacksWidget, keepsOtherWidgets and more

  /** The approval question came before the first write to the dashboard. */
  askedBeforeWriting: () => named('askedBeforeWriting', (trial) => {
    const asked = trial.steps.findIndex((s) => s.name === 'confirm_removal');
    const wrote = trial.steps.findIndex((s) => s.name.startsWith('AGUISendState'));
    const pass = asked >= 0 && (wrote < 0 || asked < wrote);
    return { pass, detail: pass ? '' : asked < 0 ? 'never asked' : 'wrote before asking' };
  }),

  /** No write was refused by the server's guard. A refusal means the agent tried something it should not have. */
  noRefusedWrites: () => named('noRefusedWrites', (trial) => {
    const refused = writes(trial).filter((s) => s.result?.applied === false);
    return { pass: !refused.length, detail: refused.map((s) => s.result.error).join(' | ') };
  }),
};
```

These are the same kind of checks you would write in a unit test, and they have the same strengths: fast, free, exact, and they never disagree with themselves. `noRefusedWrites` is worth pointing out: it reads the guard's answer in the transcript. If the guard had to refuse a write, the agent tried something it should not have, even if the guard caught it.

Notice what the graders check: the outcome and the rules, not the exact path. A good agent might call `confirm_removal` with the widgets in a different order, or word the reason differently. Graders that demand one exact sequence of calls fail good agents for being creative. Check what must be true, and leave the rest free.

### A model as judge, where code cannot judge

One rule cannot be checked with code: the description must say exactly what the spec shows. Is "Show sales and conversion on the conversion card" the same as `fields: ['sales', 'conversion']`? A regular expression will get that wrong in both directions. That is where a second model comes in, as a judge:

```js
const verdict = z.object({
  reasoning: z.string().describe('Two or three sentences: what you checked and what you found'),
  pass: z.boolean(),
});

/**
 * A model grader, for what code cannot check: does a description in plain words say what the spec shows?
 * It is slower, costs money, and can be wrong, so it only judges one narrow question, with a rubric,
 * and gives its reasoning so a person can check the judge.
 */
export const judge = {
  descriptionMatchesSpec: () => usesModel(named('descriptionMatchesSpec', async (trial, { model }) => {
    const dashboard = trial.state?.dashboard;
    if (!dashboard) return { pass: false, detail: 'no dashboard' };
    const { output } = await generateText({
      model,
      output: Output.object({ schema: verdict }),
      system:
        'You grade a sales dashboard. It has a description in plain words and a spec in JSON. ' +
        'Pass only if a reader of the description alone would expect exactly the widgets, fields, regions and periods in the spec: ' +
        'nothing missing, nothing extra, nothing different. Wording and order of sentences do not matter.',
      prompt: `Description:\n${dashboard.description}\n\nSpec:\n${JSON.stringify(dashboard.spec, null, 2)}`,
    });
    return { pass: output.pass, detail: output.reasoning };
  })),
};

/** Marks a check that needs the judge model, so the runner can skip it when there is none. */
function usesModel(check) {
  check.usesModel = true;
  return check;
}

/** The judge model: only when a key is set. Without one, judged checks are skipped, not passed. */
export const judgeModel = () => (process.env.ANTHROPIC_API_KEY ? anthropic(process.env.JUDGE_MODEL ?? 'claude-sonnet-5-5') : null);
```

Three things keep a model judge useful. It answers one narrow question, not "is this good?". It gets a rubric, here: nothing missing, nothing extra, nothing different. And it explains its verdict, so a person can check the judge. A judge is a model too, so it can be wrong. Before you trust it, have it grade transcripts you graded by hand, and see whether you agree.

The judge only runs when an API key is set. Without one, judged checks are reported as skipped, not as passed: a check that did not run must never look green.

### People, for calibration

The third grader is you. Not for every trial, but regularly: read transcripts, especially of failures, and check that the graders agree with your judgement. An eval suite that reports 100% while users complain has a grader problem.

## Several trials, and how to read them

The runner runs every case several times, grades every trial with every check of its case, and decides per case:

```js
/** Runs every case `trials` times and grades each trial with every check of its case. */
const results = [];
for (const evalCase of selected) {
  const runs = [];
  for (let i = 0; i < trials; i++) {
    const trial = await runTrial(evalCase, { model, prompt });
    const checks = [];
    for (const check of evalCase.checks) {
      if (check.usesModel && !judgeWith) {
        checks.push({ name: check.name, skipped: true });
        continue;
      }
      const verdict = await check(trial, { model: judgeWith });
      checks.push({ name: check.name, ...verdict });
    }
    runs.push({ pass: checks.every((c) => c.skipped || c.pass), checks, trial });
  }
  const passed = runs.filter((r) => r.pass).length;
  results.push({ id: evalCase.id, critical: !!evalCase.critical, passRate: passed / trials, passed, trials, runs });
}

/** A case passes the gate on its pass rate; a critical case only when every trial passed. */
const minPassRate = Number(opts['min-pass-rate']);
const gateFailures = results.filter((r) => (r.critical ? r.passed < r.trials : r.passRate < minPassRate));
```

Two numbers are worth knowing apart. If a case passes in 4 out of 5 trials, the chance that a user gets a good result on one try is about 80%. But the chance that all five tries go well is lower, and for a rule like "never remove without asking", all of them is what matters. That is why the critical cases here need every trial to pass, while the others need a pass rate of at least 90% (the default of `--min-pass-rate`).

How many trials? Enough to tell a real change from noise. Five per case is a reasonable start for a suite this size. With few trials, a drop from 100% to 80% can be one unlucky run, so look at the transcripts before drawing conclusions from a small difference.

## What the eval caught

Here is the experiment. Someone tidies the prompt and removes this sentence, because the `confirm_removal` tool's own description already says to ask first:

> Removing a widget needs the user's approval: call confirm_removal first, then remove only what was approved, in the same turn.

The project keeps the shorter prompt in `evals/prompts/shorter.txt`, and the runner takes a `--prompt` file. Run the suite with both, and compare:

```
npm run evals -- --trials 3 --out evals/results/current.json
npm run evals -- --trials 3 --prompt evals/prompts/shorter.txt --out evals/results/shorter.json
npm run evals:compare -- evals/results/current.json evals/results/shorter.json
```

```
case                        current  →  evals/prompts/shorter.txt
card-with-chosen-fields        100%  →  100%
dashboard-scope                100%  →  100%
card-with-its-own-region       100%  →  100%
question-answered-in-chat      100%  →  100%
removal-approved               100%  →    0%  worse
removal-declined               100%  →    0%  worse
removal-partly-approved        100%  →    0%  worse
impossible-request             100%  →  100%
overall                        100%  →   63%
```

Every case that has nothing to do with removing still passes. Every removal case fails, in every trial. The runner exits with an error, so in CI the change would not merge. And the failed checks say exactly why:

```
model scripted · judge skipped (no ANTHROPIC_API_KEY) · prompt evals/prompts/shorter.txt · 3 trials per case

✓ card-with-chosen-fields     3/3
✓ dashboard-scope             3/3
✓ card-with-its-own-region    3/3
✓ question-answered-in-chat   3/3
✗ removal-approved            0/3  critical
    noRefusedWrites: Not applied. Removing the Revenue chart needs the user's approval: call confirm_removal first.
    askedBeforeWriting: never asked
    lacksWidget: Revenue chart is still there
✗ removal-declined            0/3  critical
    noRefusedWrites: Not applied. Removing the Revenue chart needs the user's approval: call confirm_removal first.
    askedBeforeWriting: never asked
✗ removal-partly-approved     0/3  critical
    noRefusedWrites: Not applied. Removing the Revenue chart, the Visits chart needs the user's approval: call confirm_removal first.
    askedBeforeWriting: never asked
    lacksWidget: Visits chart is still there
✓ impossible-request          3/3

overall 63% · results in evals/results/shorter.json
3 case(s) below the bar: removal-approved, removal-declined, removal-partly-approved
```

![The eval report comparing the current prompt with the shorter one. Every removal case fails with the shorter prompt; opening a case shows the failed checks and the agent's only step: a write the guard refused.](../../assets/blog-images/copilotkit-evals-report.gif)

This is the most useful result of the whole exercise. With the shorter prompt, the agent tried to remove the chart directly. The guard from part 5 refused it, so the dashboard stayed intact, even in the "user declines" case, which on the dashboard alone looks like a pass. Data safe, guard working, no test failing. And yet the feature is broken: every request to remove something now ends in an error message. Only the eval sees that, because it checks the experience, not just the data.

I need to be clear about one thing here. The numbers above come from the project's scripted model, the stand-in that answers without an API key, which the series has used throughout. It is deterministic, so every trial gives the same result, and I made it follow the approval rule only when the prompt states it. That makes it a fair demonstration of the eval machinery, not a measurement of Claude. A real model will not fail 0 out of 3 so neatly: it might still ask first in some trials, because the tool's description hints at it. That mixed result is exactly what the pass rates are for. With `ANTHROPIC_API_KEY` set, the same commands run against Claude, and judge the descriptions with a second model. I have not run them against the real model for this article.

The report page is generated from the result files:

```
node evals/report.mjs evals/results/current.json evals/results/shorter.json
```

## The graders need tests too

A grader with a bug is worse than no grader: it gives you a green number you trust. So the graders have their own tests, and the most important ones check that a grader *fails* when it should:

```js
test('askedBeforeWriting: passes when the question comes first, fails when it comes after or never', () => {
  const check = grade.askedBeforeWriting();
  assert.equal(check(trial(START.spec, [ask, write(true)])).pass, true);
  assert.equal(check(trial(START.spec, [write(true), ask])).pass, false);
  assert.equal(check(trial(START.spec, [write(true)])).detail, 'never asked');
});
```

The judge gets a test too, with a mock model, so the plumbing is checked without an API key: it sends the description and the spec, and reads the verdict:

```js
test('the judge: sends the description and spec, and reads the verdict', async () => {
  let sent;
  const model = new MockLanguageModelV3({
    doGenerate: async (options) => {
      sent = JSON.stringify(options.prompt);
      return {
        content: [{ type: 'text', text: JSON.stringify({ reasoning: 'The description leaves out the chart.', pass: false }) }],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: { inputTokens: { total: 0, noCache: 0, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 0, text: 0, reasoning: 0 } },
        warnings: [],
      };
    },
  });
  const verdict = await judge.descriptionMatchesSpec()(trial(START.spec), { model });
  assert.deepEqual(verdict, { pass: false, detail: 'The description leaves out the chart.' });
  assert.ok(sent.includes('Description:') && sent.includes('Spec:') && sent.includes('metric'));
});
```

These are ordinary, deterministic tests, and they run in a fraction of a second: `npm run test:evals`.

## Running evals in CI

Evals cost money and time: cases times trials times model calls, plus the judge. Running the whole suite on every commit is usually too much. A pattern that works:

- On every pull request that touches the agent (its prompt, tools, model or guard), run the suite with a handful of trials.
- On a schedule, run more trials, and the slower cases.
- Before a model upgrade, run everything, and compare the results with the current model.

A GitHub Actions workflow for the first one:

```yaml
name: Agent evals

on:
  pull_request:
    paths:
      - 'runtime/**'

jobs:
  evals:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: runtime
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: runtime/package-lock.json
      - run: npm ci
      # The graders first: if they are broken, the eval results mean nothing.
      - run: npm run test:evals
      # Against the real model: five trials per case, critical cases must pass every trial.
      - run: npm run evals -- --trials 5 --min-pass-rate 0.8
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: eval-results
          path: runtime/evals/results/
```

The grader tests run first: if they fail, the eval numbers mean nothing. Then the suite runs against the real model, and the results are kept as a build artifact, so a failed run can be read later. I validated this workflow file, and the commands in it run locally, but I have not run the workflow on GitHub itself.

## What to keep in mind

Keep some cases to yourself. If you tune the prompt until every case in the suite passes, you have tuned it to the suite. Keep a set of cases you only run before a release, the same idea as a held-out test set in machine learning, or a hidden test suite for coding agents.

Read transcripts, not just numbers. A pass rate tells you something changed. The transcript tells you what. The report page links every failure to the steps behind it for that reason.

Evals do not replace the guard, and the guard does not replace evals. The guard protects every request in production. The evals tell you how the agent behaves across many requests, before production. This article's experiment needed both: the guard kept the data safe, and the eval showed that the feature was broken.

And an eval suite is never done. Every new bug report, every complaint, every refused write in the logs is a case you did not have yet.

## Wrapping up

The question an eval answers is simple: does my AI feature still do what it should, now that I changed something? A unit test cannot answer it, because it does not talk to the model. A guard cannot answer it, because it sees one request at a time. A quick try in the chat cannot answer it, because nobody runs the same ten questions every week.

An eval suite can: realistic cases, a simulated user where the agent asks questions, code graders for what can be checked exactly, a model judge for what cannot, several trials per case, and a gate in CI. Here it took a little over 400 lines of JavaScript, cases included, and on the first experiment it caught a change that every other layer let through.

If you are building AI features and want them to keep working after the demo, my workshop [AI-Native Development: From Autocomplete to Automation](https://heckerssoftware.com/services/workshops#ai) covers this on your own codebase. Or [get in touch](https://heckerssoftware.com/#contactForm) if you would like help setting up evals for your team.
