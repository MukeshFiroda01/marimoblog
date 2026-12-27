"""Contract checks for the standalone quiz and current public poll API."""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
page = (ROOT / "site" / "quizzes" / "index.html").read_text(encoding="utf-8")

if 'id="story-quiz"' not in page or 'id="craft-quiz"' not in page:
    raise SystemExit("Both standalone quizzes must be present.")
questions = re.findall(
    r'\{q:"[^"]*",a:\[(.*?)\],correct:(\d+),why:"([^"]+)"\}',
    page,
    re.S,
)
if len(questions) != 10:
    raise SystemExit(f"Expected 10 complete quiz questions, found {len(questions)}.")
for index, (choices, correct, explanation) in enumerate(questions, 1):
    if len(re.findall(r'"(?:[^"\\]|\\.)*"', choices)) != 4:
        raise SystemExit(f"Question {index} must have four answer choices.")
    if not 0 <= int(correct) < 4 or not explanation.strip():
        raise SystemExit(f"Question {index} has an invalid answer or missing explanation.")

# The Worker returns one active poll object with options[{id,label,votes}].
for contract in (
    "Array.isArray(poll.options)",
    "label.textContent=row.label",
    "JSON.stringify({poll_id:poll.id,option_id:row.id})",
    "setVote(poll.id,row.id)",
    "getVote(poll.id)",
    "if(pending||locked)return;",
    'box.querySelectorAll("button").forEach(choice=>{choice.disabled=true})',
    'box.querySelectorAll("button").forEach(choice=>{choice.disabled=false})',
    'if(!poll||!Number.isInteger(Number(poll.id)))',
    "The current poll has ended or is not available.",
    'const storageKey="marimoblog:community-poll-vote:"',
):
    if contract not in page:
        raise SystemExit(f"Poll UI is missing current Worker contract: {contract}")
if "row.option" in page or "JSON.stringify({option:" in page:
    raise SystemExit("Legacy poll response/request shape is still present.")
if 'id="poll-intro"' not in page or 'role="status"' not in page:
    raise SystemExit("Poll status and dynamic poll details must remain accessible.")

privacy = (ROOT / "site" / "privacy.html").read_text(encoding="utf-8")
if "aggregate vote count" not in privacy or "verifies one vote per person" not in privacy:
    raise SystemExit("Privacy notice must describe aggregate polling and the lack of person-level vote verification.")

print("Quiz/poll contract passed: 10 explained questions, current poll API and accurate anonymous-voting disclosure.")
