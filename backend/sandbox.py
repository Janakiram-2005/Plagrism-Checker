"""Local sandboxed code execution and structural completeness verification."""

from __future__ import annotations

import ast
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

EXEC_TIMEOUT_SEC = 2.5
COMPILE_TIMEOUT_SEC = 10.0
MAX_OUTPUT_CHARS = 4000

PLACEHOLDER_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r'^\s*(?://|#)\s*\.\.\.\s*(?:rest\s+of|remaining|more|todo)\b', re.IGNORECASE | re.MULTILINE), "Contains placeholder omission comment"),
    (re.compile(r'^\s*pass\s*#\s*todo\b', re.IGNORECASE | re.MULTILINE), "Contains unfinished pass TODO"),
    (re.compile(r'\braise\s+NotImplementedError\b'), "Contains unimplemented stub (`NotImplementedError`)"),
]


def get_available_runtimes() -> dict[str, bool]:
    """Detect locally available language runtimes/compilers for sandbox testing."""
    return {
        "Python": bool(sys.executable or shutil.which("python")),
        "JavaScript": bool(shutil.which("node")),
        "C++": bool(shutil.which("g++") or shutil.which("clang++")),
        "C": bool(shutil.which("gcc") or shutil.which("clang")),
        "Java": bool(shutil.which("javac") and shutil.which("java")),
    }


def _normalize_stdout(text: str) -> str:
    """Normalize line endings and trailing whitespace for competitive-programming output comparison."""
    lines = [line.rstrip() for line in (text or "").replace("\r\n", "\n").split("\n")]
    while lines and lines[-1] == "":
        lines.pop()
    return "\n".join(lines)


def check_completeness(code: str, language: str, expect_full_program: bool = False) -> dict[str, Any]:
    """Verify code is syntactically balanced, non-truncated, and free of placeholder stubs."""
    issues: list[str] = []
    stripped = (code or "").strip()
    if not stripped:
        return {"complete": False, "issues": ["Generated code is empty."]}

    lang = (language or "").strip().lower()

    for pat, msg in PLACEHOLDER_PATTERNS:
        if pat.search(stripped):
            issues.append(msg)

    if lang == "python":
        try:
            ast.parse(stripped)
        except SyntaxError as exc:
            issues.append(f"Python syntax error at line {exc.lineno}: {exc.msg}")
    else:
        # Check brace and parenthesis balance outside string/char literals and comments
        in_single = False
        in_double = False
        in_backtick = False
        in_line_comment = False
        in_block_comment = False
        escaped = False
        brace_bal = 0
        paren_bal = 0

        i = 0
        n = len(stripped)
        while i < n:
            ch = stripped[i]
            nxt = stripped[i + 1] if i + 1 < n else ""

            if in_line_comment:
                if ch == "\n":
                    in_line_comment = False
                i += 1
                continue
            if in_block_comment:
                if ch == "*" and nxt == "/":
                    in_block_comment = False
                    i += 2
                    continue
                i += 1
                continue
            if escaped:
                escaped = False
                i += 1
                continue
            if (in_single or in_double or in_backtick) and ch == "\\":
                escaped = True
                i += 1
                continue
            if ch == "'" and not in_double and not in_backtick:
                in_single = not in_single
            elif ch == '"' and not in_single and not in_backtick:
                in_double = not in_double
            elif ch == "`" and lang == "javascript" and not in_single and not in_double:
                in_backtick = not in_backtick
            elif not in_single and not in_double and not in_backtick:
                if ch == "/" and nxt == "/":
                    in_line_comment = True
                    i += 2
                    continue
                if ch == "/" and nxt == "*":
                    in_block_comment = True
                    i += 2
                    continue
                if ch == "{":
                    brace_bal += 1
                elif ch == "}":
                    brace_bal -= 1
                elif ch == "(":
                    paren_bal += 1
                elif ch == ")":
                    paren_bal -= 1
            i += 1

        if brace_bal != 0:
            issues.append(f"Unbalanced curly braces (delta {brace_bal}).")
        if paren_bal != 0:
            issues.append(f"Unbalanced parentheses (delta {paren_bal}).")

        if expect_full_program:
            if lang in ("c++", "c") and not re.search(r'\bmain\s*\(', stripped):
                issues.append("Full C/C++ solution is missing `main()` entrypoint.")
            elif lang == "java" and not re.search(r'\bpublic\s+static\s+void\s+main\b', stripped):
                issues.append("Full Java solution is missing `public static void main`.")

    if expect_full_program and lang == "python":
        has_io = bool(re.search(r'\b(?:input|sys\.stdin|print)\b', stripped))
        if not has_io:
            issues.append("Full Python solution appears to lack stdin/stdout I/O handling.")

    return {
        "complete": len(issues) == 0,
        "issues": issues,
    }


def _prepare_runner(code: str, language: str, workdir: Path) -> tuple[list[str] | None, list[str] | None, str | None]:
    """Write source file, compile if needed, and return (run_cmd, compile_cmd, error_msg)."""
    lang = (language or "").strip().lower()
    if lang == "python":
        src = workdir / "solution.py"
        src.write_text(code, encoding="utf-8")
        exe = sys.executable or shutil.which("python")
        if not exe:
            return None, None, "Python interpreter not found."
        return [exe, "-I", str(src)], None, None

    if lang == "javascript":
        node = shutil.which("node")
        if not node:
            return None, None, "Node.js runtime not found."
        src = workdir / "solution.js"
        src.write_text(code, encoding="utf-8")
        return [node, str(src)], None, None

    if lang == "c++":
        compiler = shutil.which("g++") or shutil.which("clang++")
        if not compiler:
            return None, None, "No local C++ compiler (g++/clang++) found."
        src = workdir / "solution.cpp"
        out_bin = workdir / ("solution.exe" if os.name == "nt" else "solution")
        src.write_text(code, encoding="utf-8")
        return [str(out_bin)], [compiler, "-O2", "-std=c++17", str(src), "-o", str(out_bin)], None

    if lang == "c":
        compiler = shutil.which("gcc") or shutil.which("clang")
        if not compiler:
            return None, None, "No local C compiler (gcc/clang) found."
        src = workdir / "solution.c"
        out_bin = workdir / ("solution.exe" if os.name == "nt" else "solution")
        src.write_text(code, encoding="utf-8")
        return [str(out_bin)], [compiler, "-O2", str(src), "-o", str(out_bin)], None

    if lang == "java":
        javac = shutil.which("javac")
        java = shutil.which("java")
        if not javac or not java:
            return None, None, "JDK (javac/java) not found."
        class_match = re.search(r'\bpublic\s+class\s+([A-Za-z_][A-Za-z0-9_]*)', code)
        class_name = class_match.group(1) if class_match else "Main"
        src = workdir / f"{class_name}.java"
        src.write_text(code, encoding="utf-8")
        return [java, "-cp", str(workdir), class_name], [javac, str(src)], None

    return None, None, f"Unsupported runtime language: {language}"


def run_code_on_tests(
    code: str,
    language: str,
    test_cases: list[dict[str, str]],
) -> dict[str, Any]:
    """Compile and execute code against stdin test cases in an isolated temp directory."""
    if not test_cases:
        return {
            "executed": False,
            "runtime_available": get_available_runtimes().get(language, False),
            "compiled": True,
            "compile_error": "",
            "passed_count": 0,
            "total_count": 0,
            "results": [],
        }

    with tempfile.TemporaryDirectory(prefix="codejudge_") as tmp:
        workdir = Path(tmp)
        run_cmd, compile_cmd, setup_err = _prepare_runner(code, language, workdir)
        if setup_err or not run_cmd:
            return {
                "executed": False,
                "runtime_available": False,
                "compiled": False,
                "compile_error": setup_err or "Runtime unavailable.",
                "passed_count": 0,
                "total_count": len(test_cases),
                "results": [],
            }

        if compile_cmd:
            try:
                comp = subprocess.run(
                    compile_cmd,
                    cwd=workdir,
                    capture_output=True,
                    text=True,
                    timeout=COMPILE_TIMEOUT_SEC,
                )
            except subprocess.TimeoutExpired:
                return {
                    "executed": True,
                    "runtime_available": True,
                    "compiled": False,
                    "compile_error": "Compilation timed out.",
                    "passed_count": 0,
                    "total_count": len(test_cases),
                    "results": [],
                }
            if comp.returncode != 0:
                return {
                    "executed": True,
                    "runtime_available": True,
                    "compiled": False,
                    "compile_error": (comp.stderr or comp.stdout or "Compilation failed.")[:MAX_OUTPUT_CHARS],
                    "passed_count": 0,
                    "total_count": len(test_cases),
                    "results": [],
                }

        results: list[dict[str, Any]] = []
        passed_count = 0
        for case in test_cases:
            stdin_data = str(case.get("input") or "")
            expected = case.get("expected_output")
            try:
                proc = subprocess.run(
                    run_cmd,
                    cwd=workdir,
                    input=stdin_data,
                    capture_output=True,
                    text=True,
                    timeout=EXEC_TIMEOUT_SEC,
                )
                stdout = _normalize_stdout(proc.stdout[:MAX_OUTPUT_CHARS])
                stderr = (proc.stderr or "")[:MAX_OUTPUT_CHARS].strip()
                timed_out = False
                rc = proc.returncode
            except subprocess.TimeoutExpired:
                stdout = ""
                stderr = f"Execution timed out after {EXEC_TIMEOUT_SEC}s."
                timed_out = True
                rc = -1

            matched = rc == 0 and not timed_out
            if expected is not None:
                matched = matched and (stdout == _normalize_stdout(str(expected)))
            if matched:
                passed_count += 1

            results.append(
                {
                    "input": stdin_data[:400],
                    "stdout": stdout[:800],
                    "stderr": stderr[:400],
                    "returncode": rc,
                    "timed_out": timed_out,
                    "expected_output": _normalize_stdout(str(expected)) if expected is not None else None,
                    "matched": matched,
                }
            )

        return {
            "executed": True,
            "runtime_available": True,
            "compiled": True,
            "compile_error": "",
            "passed_count": passed_count,
            "total_count": len(test_cases),
            "results": results,
        }


def verify_equivalence(
    original_code: str,
    candidate_code: str,
    language: str,
    test_inputs: list[str],
) -> dict[str, Any]:
    """Compare original vs candidate behavior across stdin inputs when local runtime exists."""
    cleaned_inputs = [str(inp) for inp in (test_inputs or []) if str(inp).strip()]
    if not cleaned_inputs:
        return {
            "checked": False,
            "runtime_available": get_available_runtimes().get(language, False),
            "equivalent": True,
            "passed_count": 0,
            "total_count": 0,
            "mismatch_reason": "",
        }

    orig_cases = [{"input": inp} for inp in cleaned_inputs]
    orig_run = run_code_on_tests(original_code, language, orig_cases)

    if not orig_run["executed"]:
        return {
            "checked": False,
            "runtime_available": False,
            "equivalent": True,
            "passed_count": 0,
            "total_count": len(cleaned_inputs),
            "mismatch_reason": orig_run["compile_error"],
        }

    if not orig_run["compiled"]:
        # If the student's submission itself doesn't compile (e.g. partial snippet), compare syntax only
        return {
            "checked": False,
            "runtime_available": True,
            "equivalent": True,
            "passed_count": 0,
            "total_count": len(cleaned_inputs),
            "mismatch_reason": "Original submission did not compile standalone; skipped I/O diff.",
        }

    # Only enforce cases where original produced valid exit 0 output
    valid_pairs = [
        {"input": orig_cases[idx]["input"], "expected_output": res["stdout"]}
        for idx, res in enumerate(orig_run["results"])
        if res["returncode"] == 0 and not res["timed_out"] and res["stdout"] != ""
    ]
    if not valid_pairs:
        return {
            "checked": False,
            "runtime_available": True,
            "equivalent": True,
            "passed_count": 0,
            "total_count": 0,
            "mismatch_reason": "Original code had no standalone stdin/stdout output on probe inputs.",
        }

    cand_run = run_code_on_tests(candidate_code, language, valid_pairs)
    if not cand_run["compiled"]:
        return {
            "checked": True,
            "runtime_available": True,
            "equivalent": False,
            "passed_count": 0,
            "total_count": len(valid_pairs),
            "mismatch_reason": f"Candidate failed to compile: {cand_run['compile_error']}",
        }

    mismatches: list[str] = []
    for idx, res in enumerate(cand_run["results"], start=1):
        if not res["matched"]:
            if res["timed_out"]:
                mismatches.append(f"Test #{idx} timed out.")
            elif res["returncode"] != 0:
                mismatches.append(f"Test #{idx} crashed (exit {res['returncode']}): {res['stderr']}")
            else:
                mismatches.append(
                    f"Test #{idx} output mismatch: expected {res['expected_output']!r}, got {res['stdout']!r}"
                )

    return {
        "checked": True,
        "runtime_available": True,
        "equivalent": len(mismatches) == 0,
        "passed_count": cand_run["passed_count"],
        "total_count": cand_run["total_count"],
        "mismatch_reason": "; ".join(mismatches[:2]),
    }
