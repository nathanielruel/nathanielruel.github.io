# Claims intake agent (demo)

**Live demo:** https://nathanielruel.github.io/claims-agent/

A multi-step AI agent workflow for workers' comp claims mail, built as a work sample for Pie Insurance's *Agentic Workflow Builder, Claims* role. All data is made up.

![Demo run](demo.gif)

## What it does

Each incoming document (first report of injury, attorney letter, medical note, wage statement, re-sent email) goes through five steps:

| Step | Who | What |
|---|---|---|
| 1. Intake agent | Claude | Classify the document, pull out claim fields, and quote the exact words that prove each one ([prompt](prompts/intake.md)) |
| 2. Grounding check | Code | Every quote must exist in the document, or the field is flagged and auto-routes drop to "recommend" |
| 3. Rules engine | Code | Missing required info, duplicate notices, red-flag (SIU) score, route, and autonomy level ([triage.py](triage.py), `decide()`) |
| 4. Hand-off agent | Claude | Adjuster summary, next actions, and an outreach draft when the route needs one ([prompt](prompts/notes.md)) |
| 5. Write-back | Human in the loop | Low-risk routes write to the claim system (mocked); lost-time, SIU, litigation and large-loss wait for a person |

Autonomy levels:
- **Agent does it**: medical-only fast track, index a record to its claim, merge a duplicate, ask the employer for missing info
- **Agent recommends, human approves**: lost-time (with an indemnity reserve suggestion), SIU review
- **Human decides**: litigation, large loss

The model reads; plain code decides. Thresholds such as the 30-day late report and SIU score 4 are settings a claims lead can read and change.

## Results of the recorded run

Scored against an answer key ([expected.json](expected.json)) written before the run. See the live page for the numbers and every document's full trail. 10 documents is a smoke test, not proof: a real rollout would shadow-run on hundreds of real documents next to adjusters first.

## Run it

```
python triage.py                  # Claude Code headless (`claude -p`), no API key needed
python triage.py --backend api    # Anthropic API, needs ANTHROPIC_API_KEY
```

Python standard library only. Output: `results.json`, which the page at `index.html` displays.

The indemnity reserve uses a placeholder formula (2/3 of average weekly wage x weeks off), not a real state rate table.

By Nathaniel J. Ruel.
