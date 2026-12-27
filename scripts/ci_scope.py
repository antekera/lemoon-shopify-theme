#!/usr/bin/env python3
"""Route Lighthouse by PR impact; unknown paths require the full audit."""

import json
import os
from pathlib import Path
import re
import subprocess
import sys


NON_RUNTIME_PREFIXES = ("docs/", ".codex/", ".agents/", ".claude/", "scripts/lighthouse/", ".github/actions/lighthouse/")
NON_RUNTIME_FILES = frozenset({
    ".github/workflows/ci.yml",
    ".github/workflows/deploy-production.yml",
    ".github/workflows/lighthouse-commercial.yml",
    "scripts/test_codex_workflows.py",
    "scripts/test_codex_workflow_validator.py",
    "scripts/ci_scope.py",
    "scripts/test_ci_scope.py",
    "scripts/deploy_shopify.py",
    "scripts/test_deploy_shopify.py",
})
SHA = re.compile(r"[0-9a-fA-F]{40}")
ROOT_LOCK = "package-lock.json"
EXACT_VERSION = re.compile(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}")


def is_non_runtime(path):
    return (
        path.startswith(NON_RUNTIME_PREFIXES)
        or path in NON_RUNTIME_FILES
        or ("/" not in path and path.lower().endswith(".md"))
    )


def dev_only_root_lock(revision, cwd):
    entry = subprocess.check_output(["git", "ls-tree", revision, "--", ROOT_LOCK], cwd=cwd)
    if not entry.startswith(b"100644 blob "):
        raise ValueError("Expected a regular root lockfile")
    lock = json.loads(subprocess.check_output(["git", "show", f"{revision}:{ROOT_LOCK}"], cwd=cwd))
    if not isinstance(lock, dict) or lock.get("lockfileVersion") != 3:
        raise ValueError("Expected an npm v3 lockfile")
    packages = lock.pop("packages", None)
    if not isinstance(packages, dict) or not isinstance(packages.get(""), dict):
        raise ValueError("Expected an npm package graph")
    root = packages.pop("")
    dev_dependencies = root.get("devDependencies")
    manifest = json.loads(subprocess.check_output(["git", "show", f"{revision}:package.json"], cwd=cwd))
    runtime_fields = ("dependencies", "optionalDependencies", "peerDependencies", "workspaces")
    if (
        not isinstance(dev_dependencies, dict) or not dev_dependencies
        or not isinstance(manifest, dict) or manifest.get("devDependencies") != dev_dependencies
        or any(field in root or field in manifest for field in runtime_fields)
    ):
        raise ValueError("Expected a development-only root package")
    if not packages or any(
        not path.startswith("node_modules/") or not isinstance(package, dict)
        or not isinstance(package.get("version"), str)
        or package.get("dev") is not True or "link" in package
        for path, package in packages.items()
    ):
        raise ValueError("Expected exclusively development packages without local links")
    if any(
        not isinstance(version, str) or not EXACT_VERSION.fullmatch(version)
        or packages.get(f"node_modules/{name}", {}).get("version") != version
        for name, version in dev_dependencies.items()
    ):
        raise ValueError("Expected every direct development dependency at its pinned version")
    return lock, root, packages


def is_root_tooling_update(base, head, cwd):
    try:
        ancestor = subprocess.check_output(["git", "merge-base", base, head], cwd=cwd).decode().strip()
        old_header, old_root, old_packages = dev_only_root_lock(ancestor, cwd)
        new_header, new_root, new_packages = dev_only_root_lock(head, cwd)
    except (ValueError, subprocess.CalledProcessError):
        return False
    return old_header == new_header and old_root == new_root and old_packages != new_packages


def determine_scope(event, base="", head="", cwd=None):
    if event in {"push", "workflow_dispatch"}:
        return True, "full-audit-event"
    if event != "pull_request":
        raise ValueError("Unsupported CI event")
    if not SHA.fullmatch(base) or not SHA.fullmatch(head):
        raise ValueError("PR base and head must be 40-character hexadecimal SHAs")
    # No rename detection: both the deleted old path and added new path matter.
    result = subprocess.run(
        ["git", "diff", "--no-renames", "--name-only", "-z", f"{base}...{head}"],
        cwd=cwd, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
    )
    paths = [path for path in os.fsdecode(result.stdout).split("\0") if path]
    if paths == [ROOT_LOCK] and is_root_tooling_update(base, head, cwd):
        return False, "root-dev-lock-only"
    runtime = any(not is_non_runtime(path) for path in paths)
    return runtime, "runtime-or-unknown-path" if runtime else "known-non-runtime-only"


def main():
    try:
        runtime, reason = determine_scope(
            os.environ.get("CI_EVENT_NAME", ""),
            os.environ.get("PR_BASE_SHA", ""),
            os.environ.get("PR_HEAD_SHA", ""),
        )
        output = f"runtime_changed={str(runtime).lower()}\nreason={reason}\n"
        with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as target:
            target.write(output)
        print(f"Lighthouse scope: {reason}")
        if not runtime:
            print("Lighthouse is not applicable to this PR; no performance result was measured.")
    except (ValueError, subprocess.CalledProcessError, OSError, KeyError):
        print("CI scope could not be determined; failing rather than skipping the audit.", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
