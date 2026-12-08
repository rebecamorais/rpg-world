#!/usr/bin/env python3
"""Durable task queue for the rpg-world continuous orchestrator (adianta-continuo).

Stdlib only. It never runs other programs and never touches the network: it only
reads plan files to hash them and reads/writes its own state file.

State: $ENG_STATE_DIR/orchestrator/queue.json
       (default ~/.local/state/eng/rebecamorais__rpg-world/orchestrator/queue.json)
Output: one JSON object on stdout. Exit 0 = ok, 3 = refused ({"refused": reason}),
        2 = usage error (argparse). It never ends with a traceback: a corrupt state file
        or an unexpected error is a refusal too.
"""

from __future__ import annotations

import argparse
import contextlib
import fcntl
import hashlib
import json
import os
import re
import sys
import tempfile
import time
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = "rpg.orchestrator.v1"
DEFAULT_STATE_ROOT = Path.home() / ".local/state/eng/rebecamorais__rpg-world"

# Owner-only categories, from docs/plans/2026-10-20-roadmap.md,
# "O que o agente decide sozinho (dona, 08/12)". A task tagged with any of them
# is never claimable: it becomes an owner card.
ESCALATIONS = (
    "product-direction",  # product direction or visible behaviour outside approved scope
    "monetization",
    "licensing",  # app or content licence
    "architecture-infra",  # significant architecture or infrastructure
    "rule-systems",  # supported rule systems
    "auth-security-privacy",  # auth, security and privacy policy
    "production-deploy",
    "recurring-cost",
    "destructive-data",
    "public-commitment",  # irreversible public commitment
    "breaking-content-ids",  # breaking content ids or stored data without a migration plan
)

ACTIVE = "running"
CLAIMABLE_STATES = ("pending", "interrupted")
TERMINAL = ("done",)
DEFAULT_SLOTS = 3
MAX_SLOTS = 3
DEFAULT_BUDGETS = {"max_tasks": 10, "max_minutes": 240, "max_prs": 5}

PLAN_HEADER_LINES = 20
# Plans authorize work only from these folders (relative to the repository root).
PLAN_DIRS = (("docs", "plans"), ("docs", "superpowers", "specs"))
# "**Estado:** ..." or "Estado: ..." at the start of a header line (optionally quoted or bulleted).
ESTADO_LINE_RE = re.compile(r"^\s*(?:[>-]\s*)*(?:\*\*|__)?estado(?:\*\*|__)?\s*:", re.IGNORECASE)
APPROVED_RE = re.compile(r"\baprovad[oa]s?\b", re.IGNORECASE)
# A negation anywhere before an "aprovad" in the same line makes the line unclear: refuse.
NEGATION_RE = re.compile(r"\b(?:n[ãa]o|ainda|precis\w*|aguard\w*|pendente\w*|falta\w*|nunca|nem|sem)\b",
                         re.IGNORECASE)
# Anywhere in the line: retired, or not yet ready (draft, under review, proposal). Refuse.
RETIRED_RE = re.compile(r"substitu[íi]d|arquivad|cancelad|obsolet|rascunho|\bem revis[ãa]o|\bproposta\b",
                        re.IGNORECASE)


class Refused(Exception):
    def __init__(self, reason: str, **extra):
        super().__init__(reason)
        self.reason = reason
        self.extra = extra
        self.persist = False  # save the state even though the command was refused


# ---------------------------------------------------------------- state io


def state_dir() -> Path:
    root = os.environ.get("ENG_STATE_DIR")
    base = Path(root) if root else DEFAULT_STATE_ROOT
    return base / "orchestrator"


def state_path() -> Path:
    return state_dir() / "queue.json"


def ensure_dir() -> Path:
    d = state_dir()
    d.mkdir(parents=True, exist_ok=True, mode=0o700)
    os.chmod(d, 0o700)
    return d


def now() -> float:
    return time.time()


def iso(ts: float | None = None) -> str:
    return datetime.fromtimestamp(ts if ts is not None else now(), timezone.utc).isoformat(timespec="seconds")


def empty_state() -> dict:
    return {
        "schema": SCHEMA,
        "slots": DEFAULT_SLOTS,
        "budgets": dict(DEFAULT_BUDGETS),
        "run": None,
        "tasks": {},
        "cards": {},
        "next_actions": [],
        "checkpoints": [],
    }


def load() -> dict:
    p = state_path()
    if not p.exists():
        return empty_state()
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
    except (ValueError, UnicodeDecodeError) as exc:  # JSONDecodeError is a ValueError
        raise Refused("state_corrupt", state_path=str(p), error=str(exc)) from None
    if not isinstance(data, dict) or not isinstance(data.get("tasks"), dict) or not isinstance(
            data.get("cards"), dict):
        if isinstance(data, dict) and data.get("schema") not in (None, SCHEMA):
            raise Refused("schema_mismatch", found=data.get("schema"))
        raise Refused("state_corrupt", state_path=str(p), error="not a queue object")
    if data.get("schema") != SCHEMA:
        raise Refused("schema_mismatch", found=data.get("schema"))
    return data


def save(state: dict) -> None:
    d = ensure_dir()
    fd, tmp = tempfile.mkstemp(prefix=".queue.", suffix=".tmp", dir=d)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(state, fh, indent=2, ensure_ascii=False, sort_keys=True)
            fh.write("\n")
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, 0o600)
        os.replace(tmp, state_path())
    except BaseException:
        with contextlib.suppress(FileNotFoundError):
            os.unlink(tmp)
        raise


@contextlib.contextmanager
def locked():
    d = ensure_dir()
    with open(d / "queue.lock", "a") as lock:
        os.chmod(d / "queue.lock", 0o600)
        fcntl.flock(lock, fcntl.LOCK_EX)
        try:
            yield
        finally:
            fcntl.flock(lock, fcntl.LOCK_UN)


# ---------------------------------------------------------------- helpers


def sha256_file(path: str) -> str | None:
    try:
        return hashlib.sha256(Path(path).read_bytes()).hexdigest()
    except OSError:
        return None


def repo_root_of(path: Path) -> Path | None:
    """Nearest ancestor holding .git (a directory, or a file in a worktree)."""
    for parent in path.parents:
        if (parent / ".git").exists():
            return parent
    return None


def plan_path_allowed(path: str) -> bool:
    """Only .md files under docs/plans/ or docs/superpowers/specs/ of a repository."""
    p = Path(path).resolve()
    if p.suffix != ".md":
        return False
    root = repo_root_of(p)
    if root is None:
        return False
    parts = p.relative_to(root).parts
    return any(parts[: len(d)] == d and len(parts) > len(d) for d in PLAN_DIRS)


def estado_line_approved(line: str) -> bool:
    """True only for a clear approval: some "aprovad", no negation before any of them, not retired."""
    if RETIRED_RE.search(line):
        return False
    matches = list(APPROVED_RE.finditer(line))
    if not matches:
        return False
    return not any(NEGATION_RE.search(line[: m.start()]) for m in matches)


def plan_is_approved(path: str) -> bool:
    """Conservative: every "Estado:" line in the header must clearly say approved; none means no."""
    try:
        lines = Path(path).read_text(encoding="utf-8").splitlines()[:PLAN_HEADER_LINES]
    except (OSError, UnicodeDecodeError):
        return False
    estado = [ln for ln in lines if ESTADO_LINE_RE.match(ln)]
    return bool(estado) and all(estado_line_approved(ln) for ln in estado)


def norm_area(area: str) -> tuple[str, ...]:
    return tuple(part for part in area.strip().strip("/").split("/") if part and part != ".")


def areas_overlap(a: str, b: str) -> bool:
    pa, pb = norm_area(a), norm_area(b)
    if not pa or not pb:
        return True  # an empty area means "the whole repo"
    n = min(len(pa), len(pb))
    return pa[:n] == pb[:n]


def get_task(state: dict, task_id: str) -> dict:
    task = state["tasks"].get(task_id)
    if task is None:
        raise Refused("unknown_task", task=task_id)
    return task


def running(state: dict) -> list[dict]:
    return [t for t in state["tasks"].values() if t["status"] == ACTIVE]


def slots_info(state: dict) -> dict:
    used = len(running(state))
    return {"total": state["slots"], "used": used, "free": max(0, state["slots"] - used)}


def budget_status(state: dict) -> dict:
    run = state.get("run") or {}
    b = state["budgets"]
    started = run.get("started_ts", now())
    elapsed = (now() - started) / 60.0
    exhausted = []
    if run.get("tasks_claimed", 0) >= b["max_tasks"]:
        exhausted.append("max_tasks")
    if elapsed >= b["max_minutes"]:
        exhausted.append("max_minutes")
    if run.get("prs_opened", 0) >= b["max_prs"]:
        exhausted.append("max_prs")
    return {
        **b,
        "tasks_claimed": run.get("tasks_claimed", 0),
        "prs_opened": run.get("prs_opened", 0),
        "elapsed_minutes": round(elapsed, 2),
        "exhausted": exhausted,
    }


def deps_pending(state: dict, task: dict) -> list[str]:
    out = []
    for dep in task["depends_on"]:
        d = state["tasks"].get(dep)
        if d is None or d["status"] not in TERMINAL:
            out.append(dep)
    return out


def plan_changed(task: dict) -> bool:
    scope = task["scope"]
    if scope.get("kind") != "plan":
        return False
    return sha256_file(scope["plan_path"]) != scope["plan_sha256"]


def conflicts(state: dict, task: dict) -> list[dict]:
    out = []
    for other in running(state):
        if other["id"] == task["id"]:
            continue
        # A task without areas may touch anything: it stands for the whole repository.
        for a in task["areas"] or [""]:
            for b in other["areas"] or [""]:
                if areas_overlap(a, b):
                    out.append({"task": other["id"], "area": a, "other_area": b})
    return out


def claim_refusal(state: dict, task: dict) -> tuple[str, dict] | None:
    """First reason the task can't be claimed now, or None."""
    if task.get("escalation") or task["status"] == "owner_only":
        return "owner_only", {"escalation": task.get("escalation")}
    if task.get("children"):
        return "decomposed", {"children": task["children"]}
    if task["status"] not in CLAIMABLE_STATES:
        return "not_claimable", {"status": task["status"]}
    budget = budget_status(state)
    if budget["exhausted"]:
        return "budget_exhausted", {"exhausted": budget["exhausted"]}
    if slots_info(state)["free"] <= 0:
        return "no_slots", {}
    pending = deps_pending(state, task)
    if pending:
        return "depends_pending", {"depends_pending": pending}
    if plan_changed(task):
        return "plan_changed", {"plan_path": task["scope"]["plan_path"]}
    clash = conflicts(state, task)
    if clash:
        return "files_conflict", {"conflicts": clash}
    return None


def claimable(state: dict) -> list[str]:
    return [tid for tid, t in state["tasks"].items() if claim_refusal(state, t) is None]


def open_cards(state: dict) -> list[dict]:
    return [c for c in state["cards"].values() if c["status"] == "open"]


def next_card_id(state: dict) -> str:
    return f"C{len(state['cards']) + 1}"


def new_card(state: dict, kind: str, text: str, task: str | None = None, refs: dict | None = None) -> dict:
    cid = next_card_id(state)
    card = {
        "id": cid,
        "kind": kind,
        "text": text,
        "task": task,
        "refs": refs or {},
        "status": "open",
        "created_at": iso(),
        "closed_reason": None,
    }
    state["cards"][cid] = card
    return card


def finish_parent(state: dict, task: dict) -> None:
    parent_id = task.get("parent")
    if not parent_id:
        return
    parent = state["tasks"].get(parent_id)
    if parent and all(state["tasks"][c]["status"] == "done" for c in parent["children"]):
        parent["status"] = "done"
        parent["finished_at"] = iso()
        finish_parent(state, parent)


def summary(state: dict) -> dict:
    counts: dict[str, int] = {}
    for t in state["tasks"].values():
        counts[t["status"]] = counts.get(t["status"], 0) + 1
    return counts


def compute_next_actions(state: dict) -> list[str]:
    acts = []
    for t in state["tasks"].values():
        st = t["status"]
        if st in ("running", "interrupted"):
            acts.append(f"resume {t['id']} ({st}) on branch {t.get('branch') or '-'}")
        elif st == "blocked":
            reason = t["blockers"][-1]["reason"] if t["blockers"] else "?"
            acts.append(f"unblock {t['id']}: {reason}")
        elif st == "awaiting_owner":
            acts.append(f"owner reviews PR #{(t.get('pr') or {}).get('number')} for {t['id']}")
        elif st == "pending" and not t.get("children"):
            acts.append(f"claim {t['id']}")
        acts.extend(f"{t['id']}: {a}" for a in t.get("next_actions", []))
    acts.extend(f"owner card {c['id']}: {c['text']}" for c in open_cards(state))
    return acts


# ---------------------------------------------------------------- commands


def new_run(implicit: bool = False) -> dict:
    run = {"started_at": iso(), "started_ts": now(), "tasks_claimed": 0, "prs_opened": 0, "status": "active"}
    if implicit:
        run["implicit"] = True
    return run


def run_is_open(state: dict) -> bool:
    """A run whose budgets are locked: started, not checkpointed --final, and not an unused implicit one."""
    run = state.get("run")
    if run is None or run.get("status") == "checkpointed":
        return False
    if run.get("implicit") and not run.get("tasks_claimed") and not run.get("prs_opened"):
        return False
    return True


def cmd_start(state: dict, a) -> dict:
    if a.slots is not None and not 1 <= a.slots <= MAX_SLOTS:
        raise Refused("bad_slots", slots=a.slots, allowed=[1, MAX_SLOTS])
    for key in ("max_tasks", "max_minutes", "max_prs"):
        val = getattr(a, key)
        if val is not None and val < 0:
            raise Refused("bad_budget", budget=key, value=val)
    ignored = []
    if run_is_open(state):
        # Same run: budgets and counters stay. A value may only tighten a limit, never raise it.
        mode = "continued"
        if a.slots is not None:
            if a.slots <= state["slots"]:
                state["slots"] = a.slots
            else:
                ignored.append("slots")
        for key in ("max_tasks", "max_minutes", "max_prs"):
            val = getattr(a, key)
            if val is None:
                continue
            if val <= state["budgets"][key]:
                state["budgets"][key] = val
            else:
                ignored.append(key)
    else:
        # New run (none yet, or the last one ended with checkpoint --final): fresh budgets and counters.
        mode = "new"
        state["slots"] = a.slots if a.slots is not None else DEFAULT_SLOTS
        state["budgets"] = dict(DEFAULT_BUDGETS)
        for key in ("max_tasks", "max_minutes", "max_prs"):
            val = getattr(a, key)
            if val is not None:
                state["budgets"][key] = val
        state["run"] = new_run()
    interrupted = []
    for t in state["tasks"].values():
        if t["status"] == ACTIVE:
            t["status"] = "interrupted"
            t["interrupted_at"] = iso()
            interrupted.append(t["id"])
    return {
        "started": True,
        "run": mode,
        "ignored_raises": ignored,
        "slots": slots_info(state),
        "budgets": budget_status(state),
        "claimable": claimable(state),
        "interrupted": [t["id"] for t in state["tasks"].values() if t["status"] == "interrupted"],
        "newly_interrupted": interrupted,
        "cards": open_cards(state),
    }


def _new_task(state: dict, tid: str, a, scope: dict, depends_on: list[str], parent: str | None = None) -> dict:
    if tid in state["tasks"]:
        raise Refused("task_exists", task=tid)
    for dep in depends_on:
        if dep not in state["tasks"]:
            raise Refused("unknown_dependency", task=dep)
    escalation = getattr(a, "escalation", None)
    task = {
        "id": tid,
        "title": getattr(a, "title", None) or tid,
        "issues": [int(i) for i in (getattr(a, "issue", None) or [])],
        "scope": scope,
        "depends_on": depends_on,
        "acceptance": list(getattr(a, "accept", None) or []),
        "areas": list(getattr(a, "area", None) or []),
        "branch": getattr(a, "branch", None),
        "worktree": getattr(a, "worktree", None),
        "commits": [],
        "pr": None,
        "review": [],
        "tests": [],
        "blockers": [],
        "next_actions": [],
        "escalation": escalation,
        "parent": parent,
        "children": [],
        "status": "owner_only" if escalation else "pending",
        "created_at": iso(),
    }
    state["tasks"][tid] = task
    return task


def _scope_from_args(a) -> dict:
    if a.plan:
        path = os.path.abspath(a.plan)
        digest = sha256_file(path)
        if digest is None:
            raise Refused("plan_missing", plan_path=path)
        if not plan_path_allowed(path):
            raise Refused("plan_outside_docs", plan_path=path,
                          allowed=["/".join(d) + "/" for d in PLAN_DIRS])
        if not plan_is_approved(path):
            raise Refused("plan_not_approved", plan_path=path)
        return {"kind": "plan", "plan_path": path, "plan_sha256": digest, "recorded_at": iso(), "history": []}
    if a.owner_ref:
        return {"kind": "owner_message", "owner_ref": a.owner_ref, "recorded_at": iso()}
    if a.escalation:
        return {"kind": "none"}
    raise Refused("no_scope", hint="pass --plan <approved plan> or --owner-ref <owner message>")


def cmd_add(state: dict, a) -> dict:
    scope = _scope_from_args(a)
    task = _new_task(state, a.task, a, scope, list(a.depends_on or []))
    card = None
    if task["escalation"]:
        card = new_card(
            state,
            "escalation",
            f"{task['title']} needs the owner ({task['escalation']})",
            task=task["id"],
            refs={"escalation": task["escalation"]},
        )
    return {"task": task, "card": card}


def cmd_decompose(state: dict, a) -> dict:
    parent = get_task(state, a.parent)
    if parent.get("escalation"):
        raise Refused("owner_only", escalation=parent["escalation"])
    if parent["status"] not in CLAIMABLE_STATES or parent["children"]:
        raise Refused("not_decomposable", status=parent["status"])
    created = []
    prev = None
    for spec in a.child:
        cid, _, title = spec.partition(":")
        cid = cid.strip()
        deps = list(parent["depends_on"]) + ([prev] if prev else [])
        ns = argparse.Namespace(title=title.strip() or cid, issue=parent["issues"], accept=parent["acceptance"],
                                area=a.area or parent["areas"], branch=None, worktree=None, escalation=None)
        child = _new_task(state, cid, ns, dict(parent["scope"]), deps, parent=parent["id"])
        created.append(child["id"])
        prev = cid
    parent["children"] = created
    parent["status"] = "decomposed"
    return {"parent": parent["id"], "children": created, "claimable": claimable(state)}


def cmd_claim(state: dict, a) -> dict:
    task = get_task(state, a.task)
    refusal = claim_refusal(state, task)
    if refusal:
        reason, extra = refusal
        refused = Refused(reason, task=task["id"], **extra)
        if reason == "plan_changed":
            task["scope"]["plan_changed"] = True  # flagged in the state, never silently trusted
            refused.persist = True
        raise refused
    if a.branch:
        task["branch"] = a.branch
    if a.worktree:
        task["worktree"] = a.worktree
    resumed = task["status"] == "interrupted"
    task["status"] = ACTIVE
    task["claimed_at"] = iso()
    if not resumed:
        state["run"]["tasks_claimed"] = state["run"].get("tasks_claimed", 0) + 1
    return {"claimed": task["id"], "resumed": resumed, "task": task, "slots": slots_info(state)}


def cmd_replan(state: dict, a) -> dict:
    task = get_task(state, a.task)
    scope = task["scope"]
    if scope.get("kind") != "plan":
        raise Refused("no_plan_scope", task=task["id"])
    digest = sha256_file(scope["plan_path"])
    if digest is None:
        raise Refused("plan_missing", plan_path=scope["plan_path"])
    if not plan_is_approved(scope["plan_path"]):
        raise Refused("plan_not_approved", plan_path=scope["plan_path"])
    scope["history"].append({"old": scope["plan_sha256"], "new": digest, "reason": a.reason, "at": iso()})
    scope["plan_sha256"] = digest
    scope.pop("plan_changed", None)
    return {"task": task["id"], "plan_sha256": digest}


def cmd_evidence(state: dict, a) -> dict:
    task = get_task(state, a.task)
    entry = {"value": a.value, "result": a.result, "at": iso()}
    if a.kind == "test":
        if a.result not in ("pass", "fail"):
            raise Refused("result_required", kind="test")
        task["tests"].append({"command": a.value, "result": a.result, "at": entry["at"]})
    elif a.kind == "review":
        if a.result not in ("pass", "fail"):
            raise Refused("result_required", kind="review")
        task["review"].append({"finding": a.value, "result": a.result, "reviewer": a.reviewer, "at": entry["at"]})
    elif a.kind == "commit":
        task["commits"].append(a.value)
    elif a.kind == "pr":
        try:
            number = int(a.value)
        except ValueError:
            raise Refused("bad_pr_number", value=a.value) from None
        if not task["pr"] or task["pr"]["number"] != number:
            state["run"]["prs_opened"] = state["run"].get("prs_opened", 0) + 1
        task["pr"] = {"number": number, "status": a.status or "open", "at": entry["at"]}
    return {"task": task["id"], "kind": a.kind, "budgets": budget_status(state)}


def cmd_can_publish(state: dict, a) -> dict:
    task = get_task(state, a.task)
    if task.get("escalation"):
        raise Refused("owner_only", task=task["id"])
    budget = budget_status(state)
    if budget["prs_opened"] >= budget["max_prs"]:
        raise Refused("budget_exhausted", exhausted=["max_prs"])
    if not task["tests"] or task["tests"][-1]["result"] != "pass":
        raise Refused("tests_not_passing", task=task["id"])
    if task["commits"] and not any(r["result"] == "pass" for r in task["review"]):
        raise Refused("review_missing", task=task["id"])
    if plan_changed(task):
        raise Refused("plan_changed", task=task["id"])
    return {"task": task["id"], "publish": "front-ship"}


def cmd_complete(state: dict, a) -> dict:
    task = get_task(state, a.task)
    if task["status"] not in (ACTIVE, "awaiting_owner"):
        raise Refused("not_running", status=task["status"])
    if not any(t["result"] == "pass" for t in task["tests"]) or task["tests"][-1]["result"] != "pass":
        raise Refused("tests_not_passing", task=task["id"])
    if task["commits"] and not any(r["result"] == "pass" for r in task["review"]):
        raise Refused("review_missing", task=task["id"])
    task["status"] = "done"
    task["finished_at"] = iso()
    finish_parent(state, task)
    return {"completed": task["id"], "slots": slots_info(state), "claimable": claimable(state)}


def cmd_block(state: dict, a) -> dict:
    task = get_task(state, a.task)
    if task["status"] in TERMINAL:
        raise Refused("already_done", task=task["id"])
    task["status"] = "blocked"
    task["blockers"].append({"reason": a.reason, "at": iso()})
    task["next_actions"].extend(a.next or [])
    return {"blocked": task["id"], "slots": slots_info(state), "claimable": claimable(state)}


def cmd_unblock(state: dict, a) -> dict:
    task = get_task(state, a.task)
    if task["status"] != "blocked":
        raise Refused("not_blocked", status=task["status"])
    task["status"] = "interrupted"
    task["blockers"][-1]["resolved"] = a.note or "resolved"
    return {"unblocked": task["id"], "claimable": claimable(state)}


def cmd_wait_owner(state: dict, a) -> dict:
    task = get_task(state, a.task)
    if task["status"] != ACTIVE:
        raise Refused("not_running", status=task["status"])
    if not task["pr"] or task["pr"]["number"] != a.pr:
        state["run"]["prs_opened"] = state["run"].get("prs_opened", 0) + 1
        task["pr"] = {"number": a.pr, "status": "open", "at": iso()}
    task["status"] = "awaiting_owner"
    head = task["commits"][-1] if task["commits"] else None
    card = new_card(
        state,
        "pr_review",
        f"review PR #{a.pr} ({task['title']})",
        task=task["id"],
        refs={"pr": a.pr, "pr_state": "open", "branch": task.get("branch"), "commit": head},
    )
    return {"awaiting_owner": task["id"], "card": card, "slots": slots_info(state), "claimable": claimable(state)}


def cmd_card_add(state: dict, a) -> dict:
    if a.task:
        get_task(state, a.task)
    refs = {}
    if a.plan:
        path = os.path.abspath(a.plan)
        refs["plan_path"] = path
        refs["plan_sha256"] = sha256_file(path)
    if a.pr is not None:
        refs["pr"] = a.pr
        refs["pr_state"] = a.pr_state or "open"
    if a.commit:
        refs["commit"] = a.commit
        refs["branch"] = a.branch
    card = new_card(state, a.kind, a.text, task=a.task, refs=refs)
    return {"card": card}


def cmd_card_close(state: dict, a) -> dict:
    card = state["cards"].get(a.card)
    if card is None:
        raise Refused("unknown_card", card=a.card)
    if card["status"] != "open":
        raise Refused("card_not_open", card=card["id"], status=card["status"])
    resolution = (a.resolution or "").strip()
    if not resolution:
        raise Refused("resolution_required", card=card["id"])
    if card["kind"] == "escalation" and resolution.lower() != "withdrawn":
        # Only the owner decides an escalation; the agent may only withdraw it.
        raise Refused("owner_only", card=card["id"], allowed_resolution="withdrawn")
    card["status"] = "closed"
    card["closed_reason"] = "withdrawn" if card["kind"] == "escalation" else "resolved"
    card["resolution"] = resolution
    card["closed_at"] = iso()
    return {"closed": card, "open": open_cards(state)}


def _kv(pairs: list[str] | None) -> dict[str, str]:
    out = {}
    for item in pairs or []:
        k, sep, v = item.partition("=")
        if not sep:
            raise Refused("bad_observation", value=item)
        out[k.strip()] = v.strip()
    return out


def cmd_card_reconcile(state: dict, a) -> dict:
    pr_states = {}
    for k, v in _kv(a.pr_state).items():
        try:
            pr_states[int(k)] = v.lower()
        except ValueError:
            raise Refused("bad_observation", value=f"{k}={v}", hint="--pr-state N=open|merged|closed") from None
    heads = _kv(a.branch_head)
    plan_hashes = {os.path.abspath(k): v for k, v in _kv(a.plan_hash).items()}
    closed = []
    for card in open_cards(state):
        refs = card["refs"]
        reason = None
        if refs.get("plan_path"):
            observed = plan_hashes.get(refs["plan_path"], sha256_file(refs["plan_path"]))
            if observed != refs.get("plan_sha256"):
                reason = "plan_changed"
        if reason is None and refs.get("pr") is not None and refs["pr"] in pr_states:
            if pr_states[refs["pr"]] != refs.get("pr_state", "open"):
                reason = f"pr_{pr_states[refs['pr']]}"
        if reason is None and refs.get("commit") and refs.get("branch") in heads:
            if heads[refs["branch"]] != refs["commit"]:
                reason = "commit_moved"
        if reason is None:
            continue
        card["status"] = "closed"
        card["closed_reason"] = reason
        card["closed_at"] = iso()
        closed.append({"card": card["id"], "reason": reason})
        task = state["tasks"].get(card.get("task") or "")
        if task and task["status"] == "awaiting_owner" and reason == "pr_merged":
            task["status"] = "done"
            task["pr"]["status"] = "merged"
            task["finished_at"] = iso()
            finish_parent(state, task)
        elif task and task["status"] == "awaiting_owner" and reason == "pr_closed":
            task["status"] = "blocked"
            task["pr"]["status"] = "closed"
            task["blockers"].append({"reason": "pr closed without merge", "at": iso()})
    return {"closed": closed, "open": open_cards(state)}


def cmd_checkpoint(state: dict, a) -> dict:
    budget = budget_status(state)
    final = a.final or bool(budget["exhausted"])
    if final:
        for t in running(state):
            t["status"] = "interrupted"
            t["interrupted_at"] = iso()
    acts = compute_next_actions(state) + list(a.next or [])
    remaining = [t for t in state["tasks"].values() if t["status"] not in TERMINAL]
    if budget["exhausted"]:
        exit_status = "budget_exhausted"
    elif not remaining:
        exit_status = "queue_empty"
    else:
        exit_status = "final" if final else "checkpoint"
    snap = {"at": iso(), "exit_status": exit_status, "summary": summary(state), "next_actions": acts,
            "budgets": budget}
    state["next_actions"] = acts
    state["checkpoints"].append(snap)
    state["checkpoints"] = state["checkpoints"][-50:]
    if final and state.get("run"):
        state["run"]["status"] = "checkpointed"
    return {**snap, "resumable": bool(remaining), "final": final}


def cmd_status(state: dict, a) -> dict:
    return {
        "schema": SCHEMA,
        "state_path": str(state_path()),
        "slots": slots_info(state),
        "budgets": budget_status(state),
        "summary": summary(state),
        "claimable": claimable(state),
        "tasks": state["tasks"] if a.full else {k: t["status"] for k, t in state["tasks"].items()},
        "cards": open_cards(state),
        "next_actions": state.get("next_actions", []),
    }


# ---------------------------------------------------------------- cli

COMMANDS = {
    "start": cmd_start,
    "add": cmd_add,
    "decompose": cmd_decompose,
    "claim": cmd_claim,
    "replan": cmd_replan,
    "evidence": cmd_evidence,
    "can-publish": cmd_can_publish,
    "complete": cmd_complete,
    "block": cmd_block,
    "unblock": cmd_unblock,
    "wait-owner": cmd_wait_owner,
    "card-add": cmd_card_add,
    "card-close": cmd_card_close,
    "card-reconcile": cmd_card_reconcile,
    "checkpoint": cmd_checkpoint,
    "status": cmd_status,
}

READ_ONLY = {"status"}


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="queue.py", description=__doc__.splitlines()[0])
    sub = p.add_subparsers(dest="cmd", required=True)

    s = sub.add_parser("start", help="open a run (budgets locked until checkpoint --final); running -> interrupted")
    s.add_argument("--slots", type=int, help=f"1..{MAX_SLOTS}")
    s.add_argument("--max-tasks", type=int)
    s.add_argument("--max-minutes", type=float)
    s.add_argument("--max-prs", type=int)

    s = sub.add_parser("add", help="add a task")
    s.add_argument("--task", required=True)
    s.add_argument("--title")
    s.add_argument("--issue", action="append", type=int)
    s.add_argument("--plan", help="approved plan file (header says 'aprovado'); its sha256 is recorded")
    s.add_argument("--owner-ref", help="reference to the owner's message that delegated this")
    s.add_argument("--depends-on", action="append")
    s.add_argument("--accept", action="append", help="acceptance criterion")
    s.add_argument("--area", action="append", help="file or directory prefix the task touches")
    s.add_argument("--branch")
    s.add_argument("--worktree")
    s.add_argument("--escalation", choices=ESCALATIONS)

    s = sub.add_parser("decompose", help="split a task into ordered child tasks")
    s.add_argument("--parent", required=True)
    s.add_argument("--child", action="append", required=True, help="ID[:title], in execution order")
    s.add_argument("--area", action="append", help="areas for the children (default: parent's)")

    s = sub.add_parser("claim", help="take a slot for a task")
    s.add_argument("--task", required=True)
    s.add_argument("--branch")
    s.add_argument("--worktree")

    s = sub.add_parser("replan", help="re-record an edited approved plan's hash after reviewing the diff")
    s.add_argument("--task", required=True)
    s.add_argument("--reason", required=True)

    s = sub.add_parser("evidence", help="record test/review/commit/pr evidence")
    s.add_argument("--task", required=True)
    s.add_argument("--kind", required=True, choices=("test", "review", "commit", "pr"))
    s.add_argument("--value", required=True)
    s.add_argument("--result", choices=("pass", "fail"))
    s.add_argument("--reviewer")
    s.add_argument("--status", choices=("open", "draft", "merged", "closed"))

    s = sub.add_parser("can-publish", help="check budgets and evidence before front-ship opens a PR")
    s.add_argument("--task", required=True)

    s = sub.add_parser("complete", help="mark done (needs passing tests; review if commits)")
    s.add_argument("--task", required=True)

    s = sub.add_parser("block", help="mark blocked and free the slot")
    s.add_argument("--task", required=True)
    s.add_argument("--reason", required=True)
    s.add_argument("--next", action="append")

    s = sub.add_parser("unblock", help="blocked -> interrupted (resumable)")
    s.add_argument("--task", required=True)
    s.add_argument("--note")

    s = sub.add_parser("wait-owner", help="PR opened; wait for the owner and free the slot")
    s.add_argument("--task", required=True)
    s.add_argument("--pr", type=int, required=True)

    s = sub.add_parser("card-add", help="add an owner decision card")
    s.add_argument("--text", required=True)
    s.add_argument("--kind", default="decision")
    s.add_argument("--task")
    s.add_argument("--plan")
    s.add_argument("--pr", type=int)
    s.add_argument("--pr-state")
    s.add_argument("--commit")
    s.add_argument("--branch")

    s = sub.add_parser("card-close", help="close a card with a resolution (escalations: only 'withdrawn')")
    s.add_argument("--card", required=True)
    s.add_argument("--resolution", required=True)

    s = sub.add_parser("card-reconcile", help="close cards whose subject changed (observed values as args)")
    s.add_argument("--pr-state", action="append", help="N=open|merged|closed")
    s.add_argument("--branch-head", action="append", help="BRANCH=SHA")
    s.add_argument("--plan-hash", action="append", help="PATH=SHA256 (default: hash the file)")

    s = sub.add_parser("checkpoint", help="write next_actions; --final (or an exhausted budget) ends the run")
    s.add_argument("--final", action="store_true")
    s.add_argument("--next", action="append")

    s = sub.add_parser("status", help="show the queue")
    s.add_argument("--full", action="store_true")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        with locked():
            state = load()
            try:
                result = _dispatch(state, args)
            except Refused as r:
                if r.persist:
                    save(state)
                raise
    except Refused as r:
        print(json.dumps({"refused": r.reason, **r.extra}, ensure_ascii=False, sort_keys=True))
        return 3
    except Exception as exc:  # never a traceback: the caller reads JSON
        print(json.dumps({"refused": "internal_error", "error": f"{type(exc).__name__}: {exc}"},
                         ensure_ascii=False, sort_keys=True))
        return 3
    print(json.dumps(result, ensure_ascii=False, sort_keys=True, indent=2))
    return 0


def _dispatch(state: dict, args) -> dict:
    if args.cmd not in READ_ONLY and args.cmd != "start" and state.get("run") is None:
        state["run"] = new_run(implicit=True)
    result = COMMANDS[args.cmd](state, args)
    if args.cmd not in READ_ONLY:
        save(state)
    return result


if __name__ == "__main__":
    sys.exit(main())
