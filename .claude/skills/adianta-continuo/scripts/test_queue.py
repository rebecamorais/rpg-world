#!/usr/bin/env python3
"""Tests for queue.py. Each test runs against its own temporary ENG_STATE_DIR.

Run: python3 .claude/skills/adianta-continuo/scripts/test_queue.py -v
"""

from __future__ import annotations

import contextlib
import importlib.util
import io
import json
import os
import stat
import tempfile
import unittest
from pathlib import Path

HERE = Path(__file__).resolve().parent
SKILL_MD = HERE.parent / "SKILL.md"
QUEUE_PY = HERE / "queue.py"

# Loaded under another name: "queue" would shadow the standard library module.
_spec = importlib.util.spec_from_file_location("rpg_orchestrator_queue", QUEUE_PY)
q = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(q)

APPROVED_PLAN = "# Plano\n\n**Estado:** aprovado em 08/12.\n\n### Tarefa 1\n"


class QueueTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.tmp = Path(self._tmp.name)
        self._old_env = os.environ.get("ENG_STATE_DIR")
        os.environ["ENG_STATE_DIR"] = str(self.tmp / "state")

    def tearDown(self):
        if self._old_env is None:
            os.environ.pop("ENG_STATE_DIR", None)
        else:
            os.environ["ENG_STATE_DIR"] = self._old_env
        self._tmp.cleanup()

    # helpers ---------------------------------------------------------

    def run_q(self, *argv: str) -> tuple[int, dict]:
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            code = q.main([str(a) for a in argv])
        return code, json.loads(out.getvalue())

    def ok(self, *argv: str) -> dict:
        code, data = self.run_q(*argv)
        self.assertEqual(code, 0, data)
        return data

    def refused(self, reason: str, *argv: str) -> dict:
        code, data = self.run_q(*argv)
        self.assertEqual(code, 3, data)
        self.assertEqual(data["refused"], reason, data)
        return data

    def add(self, tid: str, *extra: str) -> dict:
        return self.ok("add", "--task", tid, "--owner-ref", "chat 2026-12-08", *extra)

    def finish(self, tid: str) -> dict:
        self.ok("evidence", "--task", tid, "--kind", "test", "--value", "npm run test:unit", "--result", "pass")
        return self.ok("complete", "--task", tid)

    def plan(self, name: str = "plan.md", text: str = APPROVED_PLAN, folder: str = "docs/plans") -> Path:
        """A plan inside a fake repository (tmp/repo with a .git), under `folder`."""
        repo = self.tmp / "repo"
        (repo / ".git").mkdir(parents=True, exist_ok=True)
        p = repo / folder / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, encoding="utf-8")
        return p

    # scenarios -------------------------------------------------------

    def test_01_completed_task_replenishes_slot(self):
        self.ok("start", "--slots", "2")
        for tid, area in (("t1", "src/a"), ("t2", "src/b"), ("t3", "src/c")):
            self.add(tid, "--area", area)
        self.ok("claim", "--task", "t1")
        self.ok("claim", "--task", "t2")
        self.refused("no_slots", "claim", "--task", "t3")
        self.ok("evidence", "--task", "t1", "--kind", "commit", "--value", "abc123")
        self.ok("evidence", "--task", "t1", "--kind", "test", "--value", "npm test", "--result", "pass")
        self.refused("review_missing", "complete", "--task", "t1")
        self.ok("evidence", "--task", "t1", "--kind", "review", "--value", "no findings", "--result", "pass")
        done = self.ok("complete", "--task", "t1")
        self.assertEqual(done["slots"]["free"], 1)
        self.assertIn("t3", done["claimable"])
        self.ok("claim", "--task", "t3")

    def test_02_large_issue_decomposed_child_by_child(self):
        self.ok("start")
        self.add("big", "--issue", "287", "--area", "content/dnd5e")
        dec = self.ok("decompose", "--parent", "big", "--child", "big-1:parte 1", "--child", "big-2:parte 2",
                      "--child", "big-3:parte 3")
        self.assertEqual(dec["children"], ["big-1", "big-2", "big-3"])
        self.assertEqual(dec["claimable"], ["big-1"])
        self.refused("decomposed", "claim", "--task", "big")
        self.refused("depends_pending", "claim", "--task", "big-2")
        for cid in ("big-1", "big-2", "big-3"):
            self.ok("claim", "--task", cid)
            self.finish(cid)
            status = self.ok("status")["tasks"]
            self.assertEqual(status["big"], "done" if cid == "big-3" else "decomposed")
        self.assertEqual(self.ok("status", "--full")["tasks"]["big-2"]["issues"], [287])

    def test_03_approved_plan_claims_without_card_edited_plan_refused(self):
        self.ok("start")
        plan = self.plan()
        added = self.ok("add", "--task", "p1", "--plan", plan, "--area", "docs")
        self.assertIsNone(added["card"])
        self.assertEqual(added["task"]["scope"]["kind"], "plan")
        self.assertEqual(len(added["task"]["scope"]["plan_sha256"]), 64)
        self.ok("add", "--task", "p2", "--plan", plan, "--area", "src")
        self.ok("claim", "--task", "p1")
        self.assertEqual(self.ok("status")["cards"], [])
        plan.write_text(APPROVED_PLAN + "\n- edited by someone\n", encoding="utf-8")
        self.refused("plan_changed", "claim", "--task", "p2")
        self.assertTrue(self.ok("status", "--full")["tasks"]["p2"]["scope"]["plan_changed"])
        draft = self.plan("draft.md", "# Plano\n\n**Estado:** rascunho.\n")
        self.refused("plan_not_approved", "add", "--task", "p3", "--plan", draft)
        self.refused("no_scope", "add", "--task", "p4")

    def test_04_blocked_task_does_not_stop_independent_tasks(self):
        self.ok("start", "--slots", "1")
        self.add("a", "--area", "src/a")
        self.add("b", "--area", "src/b")
        self.add("c", "--area", "src/c", "--depends-on", "a")
        self.ok("claim", "--task", "a")
        blocked = self.ok("block", "--task", "a", "--reason", "SRD PDF unclear", "--next", "ask owner p. 12")
        self.assertEqual(blocked["slots"]["free"], 1)
        self.assertIn("b", blocked["claimable"])
        self.assertNotIn("c", blocked["claimable"])
        self.ok("claim", "--task", "b")
        self.finish("b")

    def test_05_awaiting_owner_pr_does_not_block_unrelated_claims(self):
        self.ok("start", "--slots", "1")
        self.add("a", "--area", "src/a")
        self.add("b", "--area", "src/b")
        self.ok("claim", "--task", "a")
        self.ok("evidence", "--task", "a", "--kind", "test", "--value", "npm test", "--result", "pass")
        waited = self.ok("wait-owner", "--task", "a", "--pr", "400")
        self.assertEqual(waited["card"]["refs"]["pr"], 400)
        self.assertEqual(waited["slots"]["free"], 1)
        self.ok("claim", "--task", "b")
        self.assertEqual(self.ok("status")["tasks"]["a"], "awaiting_owner")

    def test_06_publishing_only_through_front_ship(self):
        text = SKILL_MD.read_text(encoding="utf-8")
        self.assertIn("front-ship", text)
        self.assertIn("bot.py open-pr", text)
        parser = q.build_parser()
        subs = next(a for a in parser._actions if a.dest == "cmd").choices
        names = set(subs)
        self.assertEqual(names, set(q.COMMANDS))
        for forbidden in ("merge", "approve", "push", "auto-merge", "deploy", "open-pr", "pr", "ship"):
            self.assertNotIn(forbidden, names)
        for name in names:
            for word in ("merge", "approve", "push", "deploy"):
                self.assertNotIn(word, name)

    def test_07_stale_card_reconciled(self):
        self.ok("start")
        plan = self.plan()
        c_plan = self.ok("card-add", "--text", "decide X in the plan", "--plan", plan)["card"]["id"]
        c_pr = self.ok("card-add", "--text", "approve PR 401", "--pr", "401")["card"]["id"]
        c_commit = self.ok("card-add", "--text", "check commit", "--commit", "aaa", "--branch", "feat/x")["card"]["id"]
        c_keep = self.ok("card-add", "--text", "still valid", "--pr", "402")["card"]["id"]
        self.add("a", "--area", "src/a")
        self.ok("claim", "--task", "a")
        c_task = self.ok("wait-owner", "--task", "a", "--pr", "403")["card"]["id"]
        # nothing observed changed yet
        self.assertEqual(self.ok("card-reconcile", "--pr-state", "402=open")["closed"], [])
        plan.write_text(APPROVED_PLAN + "\nresolved\n", encoding="utf-8")
        res = self.ok("card-reconcile", "--pr-state", "401=merged", "--pr-state", "402=open",
                      "--pr-state", "403=merged", "--branch-head", "feat/x=bbb")
        closed = {c["card"]: c["reason"] for c in res["closed"]}
        self.assertEqual(closed, {c_plan: "plan_changed", c_pr: "pr_merged", c_commit: "commit_moved",
                                  c_task: "pr_merged"})
        self.assertEqual([c["id"] for c in res["open"]], [c_keep])
        self.assertEqual(self.ok("status")["tasks"]["a"], "done")

    def test_08_shared_file_conflict_refused(self):
        self.ok("start")
        self.add("a", "--area", "content/dnd5e/srd-5.1")
        self.add("b", "--area", "content/dnd5e/srd-5.1/items.json")
        self.add("c", "--area", "content/dnd5e/srd-5.2")
        self.add("d", "--area", "content/dnd5e/srd-5.10")
        self.ok("claim", "--task", "a")
        res = self.refused("files_conflict", "claim", "--task", "b")
        self.assertEqual(res["conflicts"][0]["task"], "a")
        self.ok("claim", "--task", "c")
        self.ok("claim", "--task", "d")  # srd-5.10 is not under srd-5.1

    def test_09_interrupted_run_resumes_from_state(self):
        self.ok("start")
        self.add("a", "--area", "src/a", "--branch", "feat/a")
        self.ok("claim", "--task", "a", "--worktree", "/wt/a")
        self.ok("evidence", "--task", "a", "--kind", "commit", "--value", "c0ffee")
        # the session dies here; a new one starts
        started = self.ok("start")
        self.assertEqual(started["newly_interrupted"], ["a"])
        self.assertIn("a", started["interrupted"])
        self.assertIn("a", started["claimable"])
        resumed = self.ok("claim", "--task", "a")
        self.assertTrue(resumed["resumed"])
        self.assertEqual(resumed["task"]["commits"], ["c0ffee"])
        self.assertEqual(resumed["task"]["worktree"], "/wt/a")

    def test_10_budget_exhaustion_returns_resumable_checkpoint(self):
        self.ok("start", "--max-tasks", "1")
        self.add("a", "--area", "src/a")
        self.add("b", "--area", "src/b")
        self.ok("claim", "--task", "a")
        res = self.refused("budget_exhausted", "claim", "--task", "b")
        self.assertEqual(res["exhausted"], ["max_tasks"])
        cp = self.ok("checkpoint")
        self.assertEqual(cp["exit_status"], "budget_exhausted")
        self.assertTrue(cp["resumable"])
        self.assertTrue(cp["final"])
        self.assertTrue(any("resume a" in n for n in cp["next_actions"]))
        self.assertTrue(any("claim b" in n for n in cp["next_actions"]))
        self.assertEqual(self.ok("status")["tasks"]["a"], "interrupted")
        # a new run resets the counters and resumes
        self.ok("start", "--max-tasks", "5")
        self.ok("claim", "--task", "a")
        self.ok("claim", "--task", "b")
        # the PR budget refuses publishing too
        self.ok("start", "--max-prs", "0")
        self.refused("budget_exhausted", "can-publish", "--task", "a")

    def test_11_owner_only_escalation_never_claimable(self):
        self.ok("start")
        for cat in q.ESCALATIONS:
            added = self.ok("add", "--task", f"e-{cat}", "--escalation", cat, "--area", f"x/{cat}")
            self.assertEqual(added["task"]["status"], "owner_only")
            self.assertEqual(added["card"]["kind"], "escalation")
            self.refused("owner_only", "claim", "--task", f"e-{cat}")
            self.refused("owner_only", "decompose", "--parent", f"e-{cat}", "--child", "x")
        status = self.ok("status")
        self.assertEqual(status["claimable"], [])
        self.assertEqual(len(status["cards"]), len(q.ESCALATIONS))
        with self.assertRaises(SystemExit), contextlib.redirect_stderr(io.StringIO()):
            q.main(["add", "--task", "bogus", "--owner-ref", "x", "--escalation", "not-a-category"])

    def test_12_security_no_shell_out_and_private_state_dir(self):
        src = QUEUE_PY.read_text(encoding="utf-8")
        for needle in ("import subprocess", "from subprocess", "os.system", "os.popen", "os.exec", "os.spawn",
                       "import socket", "urllib", "http.client", "import pty"):
            self.assertNotIn(needle, src)
        self.ok("start")
        d = Path(os.environ["ENG_STATE_DIR"]) / "orchestrator"
        self.assertEqual(stat.S_IMODE(d.stat().st_mode), 0o700)
        self.assertEqual(stat.S_IMODE((d / "queue.json").stat().st_mode), 0o600)
        data = json.loads((d / "queue.json").read_text(encoding="utf-8"))
        self.assertEqual(data["schema"], "rpg.orchestrator.v1")
        self.assertEqual([p.name for p in d.iterdir() if p.name.endswith(".tmp")], [])

    # review findings (regressions) -----------------------------------

    def test_13_tasks_without_areas_conflict_with_everything(self):
        self.ok("start")
        self.add("a")
        self.add("b")
        self.add("c", "--area", "src/c")
        self.ok("claim", "--task", "a")
        self.assertEqual(self.refused("files_conflict", "claim", "--task", "b")["conflicts"][0]["task"], "a")
        self.refused("files_conflict", "claim", "--task", "c")
        self.finish("a")
        self.ok("claim", "--task", "c")
        self.refused("files_conflict", "claim", "--task", "b")  # a running task with areas blocks one without

    def test_14_slots_limited_to_1_to_3(self):
        for bad in ("0", "4", "-1", "100"):
            res = self.refused("bad_slots", "start", "--slots", bad)
            self.assertEqual(res["allowed"], [1, 3])
        for good in ("1", "3"):
            self.assertEqual(self.ok("start", "--slots", good)["slots"]["total"], int(good))
            self.ok("checkpoint", "--final")  # a new run may choose its slots again
        self.refused("bad_budget", "start", "--max-tasks", "-1")

    def test_15_budgets_not_raisable_within_a_run(self):
        self.ok("start", "--max-tasks", "1", "--max-prs", "1", "--max-minutes", "30", "--slots", "2")
        self.add("a", "--area", "src/a")
        self.add("b", "--area", "src/b")
        self.ok("claim", "--task", "a")
        again = self.ok("start", "--max-tasks", "50", "--max-prs", "9", "--max-minutes", "999", "--slots", "3")
        self.assertEqual(again["run"], "continued")
        self.assertEqual(sorted(again["ignored_raises"]), ["max_minutes", "max_prs", "max_tasks", "slots"])
        self.assertEqual(again["newly_interrupted"], ["a"])
        b = again["budgets"]
        self.assertEqual((b["max_tasks"], b["max_prs"], b["max_minutes"], b["tasks_claimed"]), (1, 1, 30, 1))
        self.assertEqual(again["slots"]["total"], 2)
        self.refused("budget_exhausted", "claim", "--task", "b")
        # tightening is allowed
        tight = self.ok("start", "--max-prs", "0", "--slots", "1")
        self.assertEqual((tight["budgets"]["max_prs"], tight["slots"]["total"]), (0, 1))
        self.assertEqual(tight["ignored_raises"], [])
        # an exhausted budget makes the checkpoint final; then a new run may set fresh budgets
        self.assertTrue(self.ok("checkpoint")["final"])
        fresh = self.ok("start", "--max-tasks", "5")
        self.assertEqual(fresh["run"], "new")
        self.assertEqual((fresh["budgets"]["max_tasks"], fresh["budgets"]["tasks_claimed"]), (5, 0))
        self.assertEqual(fresh["budgets"]["max_prs"], q.DEFAULT_BUDGETS["max_prs"])
        self.assertEqual(fresh["slots"]["total"], 3)
        self.ok("claim", "--task", "b")
        # a plain checkpoint is not the end of the run: budgets stay locked
        self.assertFalse(self.ok("checkpoint")["final"])
        self.assertEqual(self.ok("start", "--max-tasks", "50")["ignored_raises"], ["max_tasks"])
        self.ok("checkpoint", "--final")
        self.assertEqual(self.ok("start", "--max-tasks", "50")["budgets"]["max_tasks"], 50)

    def test_16_implicit_run_with_claims_also_locks_budgets(self):
        self.add("a", "--area", "src/a")  # no start: an implicit run, nothing spent yet
        self.assertEqual(self.ok("start", "--max-tasks", "1")["run"], "new")
        self.ok("checkpoint", "--final")
        self.add("b", "--area", "src/b")
        self.ok("claim", "--task", "b")  # claims inside the checkpointed run's counters
        os.environ["ENG_STATE_DIR"] = str(self.tmp / "state2")
        self.add("c", "--area", "src/c")
        self.ok("claim", "--task", "c")  # implicit run, a task already claimed
        self.assertEqual(self.ok("start", "--max-tasks", "99")["run"], "continued")

    def test_17_plan_approval_is_conservative(self):
        self.ok("start")
        negatives = [
            "**Estado:** ainda não foi aprovado.",
            "**Estado:** precisa ser aprovada pela dona.",
            "**Estado:** não aprovado.",
            "**Estado:** nao aprovado",
            "**Estado:** aguardando ser aprovado.",
            "**Estado:** pendente; será aprovado depois.",
            "**Estado:** **substituído** em 05/12; estava aprovado.",
            "**Estado:** aprovado, depois arquivado.",
            "**Estado:** rascunho.",
            "**Estado:** em revisão. O plano anterior foi aprovado.",
            "**Estado:** proposta aprovada pela revisão; falta a dona.",
            "Aprovado por ninguém, sem linha de estado.",
            "**Estado:** aprovado.\n**Estado:** ainda não aprovado.",
        ]
        for i, line in enumerate(negatives):
            plan = self.plan(f"neg-{i}.md", f"# Plano\n\n{line}\n")
            self.refused("plan_not_approved", "add", "--task", f"n{i}", "--plan", plan)
        positives = [
            "**Estado:** aprovado em 08/12.",
            "Estado: aprovada pela dona em 08/12; tarefa 1 feita.",
            "**Estado:** aprovado em 04/12; parte 2 entregue, decisões 21 a 28 a conferir.",
        ]
        for i, line in enumerate(positives):
            plan = self.plan(f"pos-{i}.md", f"# Plano\n\n{line}\n")
            self.ok("add", "--task", f"p{i}", "--plan", plan, "--area", f"x/{i}")
        spec = self.plan("spec.md", APPROVED_PLAN, folder="docs/superpowers/specs")
        self.ok("add", "--task", "spec", "--plan", spec, "--area", "y")

    def test_18_plan_paths_restricted_to_docs(self):
        self.ok("start")
        outside = [
            self.plan("plan.md", folder="docs/research"),
            self.plan("plan.md", folder="."),
            self.plan("plan.md", folder="docs/plansx"),
            self.plan("plan.txt", folder="docs/plans"),
        ]
        loose = self.tmp / "loose.md"  # not inside any repository
        loose.write_text(APPROVED_PLAN, encoding="utf-8")
        outside.append(loose)
        sneaky = self.tmp / "repo" / "docs" / "plans" / ".." / ".." / "notes.md"
        sneaky.write_text(APPROVED_PLAN, encoding="utf-8")
        outside.append(sneaky)
        for i, path in enumerate(outside):
            self.refused("plan_outside_docs", "add", "--task", f"o{i}", "--plan", path)

    def test_19_card_close(self):
        self.ok("start")
        dec = self.ok("card-add", "--text", "pick a name")["card"]["id"]
        closed = self.ok("card-close", "--card", dec, "--resolution", "owner chose 'Grimório' in chat")
        self.assertEqual(closed["closed"]["status"], "closed")
        self.assertEqual(closed["closed"]["resolution"], "owner chose 'Grimório' in chat")
        self.assertEqual(self.ok("status")["cards"], [])
        self.refused("card_not_open", "card-close", "--card", dec, "--resolution", "again")
        self.refused("unknown_card", "card-close", "--card", "C99", "--resolution", "x")
        esc = self.ok("add", "--task", "e", "--escalation", "monetization", "--area", "x")["card"]["id"]
        for res in ("approved", "aprovado", "owner approved it", "done"):
            self.refused("owner_only", "card-close", "--card", esc, "--resolution", res)
        self.refused("resolution_required", "card-close", "--card", esc, "--resolution", "  ")
        w = self.ok("card-close", "--card", esc, "--resolution", "withdrawn")["closed"]
        self.assertEqual(w["closed_reason"], "withdrawn")
        self.assertEqual(self.ok("status")["tasks"]["e"], "owner_only")
        self.refused("owner_only", "claim", "--task", "e")

    def test_20_bad_input_never_crashes(self):
        self.ok("start")
        res = self.refused("bad_observation", "card-reconcile", "--pr-state", "abc=merged")
        self.assertIn("abc", res["value"])
        self.refused("bad_observation", "card-reconcile", "--pr-state", "nope")
        qf = Path(os.environ["ENG_STATE_DIR"]) / "orchestrator" / "queue.json"
        qf.write_text("{not json", encoding="utf-8")
        self.refused("state_corrupt", "status")
        self.refused("state_corrupt", "start")
        self.assertEqual(qf.read_text(encoding="utf-8"), "{not json")  # left for a human to inspect
        qf.write_text("[1, 2]", encoding="utf-8")
        self.refused("state_corrupt", "status")
        qf.write_bytes(b"\xff\xfe\x00")
        self.refused("state_corrupt", "status")
        qf.write_text(json.dumps({"schema": "other.v9", "tasks": {}, "cards": {}}), encoding="utf-8")
        self.refused("schema_mismatch", "status")
        with self.assertRaises(SystemExit) as ctx, contextlib.redirect_stderr(io.StringIO()):
            q.main(["start", "--slots", "two"])
        self.assertEqual(ctx.exception.code, 2)


if __name__ == "__main__":
    unittest.main()
