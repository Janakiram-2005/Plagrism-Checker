"""Local competitive programming style heuristics and structural similarity diff."""

from __future__ import annotations

import ast
import difflib
import re
from typing import Any

# Keywords preserved during structural normalization so control-flow and language
# structure remain visible while arbitrary identifier renaming collapses.
STRUCTURAL_KEYWORDS = {
    # Shared / C / C++ / Java / JS
    "if", "else", "elif", "for", "while", "do", "switch", "case", "default",
    "break", "continue", "return", "try", "catch", "except", "finally", "throw",
    "throws", "raise", "class", "struct", "enum", "interface", "extends",
    "implements", "public", "private", "protected", "static", "final", "const",
    "constexpr", "void", "int", "long", "short", "char", "float", "double",
    "bool", "boolean", "string", "str", "auto", "var", "let", "function", "def",
    "lambda", "async", "await", "yield", "import", "from", "as", "include",
    "define", "using", "namespace", "typedef", "template", "typename", "new",
    "delete", "this", "self", "super", "true", "false", "null", "nullptr",
    "none", "and", "or", "not", "in", "is", "pass", "with", "assert",
    "sizeof", "unsigned", "signed", "vector", "map", "unordered_map", "set",
    "unordered_set", "pair", "tuple", "queue", "deque", "stack", "priority_queue",
    "array", "list", "dict", "range", "len", "enumerate", "zip", "sort", "sorted",
    "min", "max", "sum", "abs", "push_back", "emplace_back", "pop_back",
    "begin", "end", "size", "length", "empty", "main",
}

TOKEN_PATTERN = re.compile(
    r"""
    (?P<STRING>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)
    | (?P<NUMBER>\b\d+(?:\.\d+)?(?:[uUlLfF]+)?\b)
    | (?P<IDENT>\b[A-Za-z_][A-Za-z0-9_]*\b)
    | (?P<OP>==|!=|<=|>=|&&|\|\||<<|>>|->|\+=|-=|\*=|/=|%=|\+\+|--|::|=>|[+\-*/%<>=!&|^~?:;.,(){}\[\]])
    """,
    re.VERBOSE,
)

DOCSTRING_PATTERN = re.compile(r'("""[\s\S]*?"""|\'\'\'[\s\S]*?\'\'\')')

# Matches strings first so URLs or comment-like text inside strings are preserved.
CPP_STYLE_COMMENT_OR_STRING = re.compile(
    r'("(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\'|`(?:\\.|[^`\\])*`)'
    r'|(/\*[\s\S]*?\*/|//[^\n]*)'
)

PY_COMMENT_OR_STRING = re.compile(
    r'("""[\s\S]*?"""|\'\'\'[\s\S]*?\'\'\'|"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\')'
    r'|(#[^\n]*)'
)

DEFENSIVE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r'\bisinstance\s*\('), "Runtime type checking (`isinstance`) rare in contest code"),
    (re.compile(r'\braise\s+(?:ValueError|TypeError|RuntimeError|IndexError)\b'), "Defensive exception throwing (`raise ValueError/TypeError`)"),
    (re.compile(r'\bthrow\s+new\s+(?:IllegalArgumentException|RuntimeException|std::invalid_argument)\b'), "Defensive exception throwing (`throw new ...`)"),
    (re.compile(r'\bif\s*\(\s*(?:not\s+\w+|\w+\s+is\s+None|\w+\s*==\s*(?:null|nullptr|NULL)|!\w+\.length|!\w+\.size\(\)|len\(\w+\)\s*==\s*0)\s*\)'), "Defensive null/empty-input guard boilerplate"),
    (re.compile(r'\btry\s*[:{]'), "Try/catch error handling block rare in timed competitive submissions"),
    (re.compile(r'@dataclass|from\s+typing\s+import|:\s*(?:List|Dict|Optional|Tuple|Sequence)\['), "Heavy typing/dataclass scaffolding atypical of timed contests"),
    (re.compile(r'\bif\s+__name__\s*==\s*["\']__main__["\']\s*:'), "Formal `__main__` entrypoint boilerplate"),
]

AI_PHRASE_PATTERNS: list[re.Pattern[str]] = [
    re.compile(r'\b(?:step\s*\d+|time\s*complexity|space\s*complexity|edge\s*cases?|initialize|base\s*case|helper\s*function)\b', re.IGNORECASE),
    re.compile(r'\b(?:args|returns|raises|example|note)\s*:', re.IGNORECASE),
]


def _extract_comments_and_code_lines(code: str, language: str) -> tuple[int, int, list[str]]:
    """Count non-empty code lines, comment lines, and extract comment text."""
    lang = (language or "").strip().lower()
    comment_texts: list[str] = []
    comment_line_indices: set[int] = set()
    code_line_indices: set[int] = set()

    lines = code.splitlines()

    if lang == "python":
        # Identify triple-quoted docstring blocks first
        for match in DOCSTRING_PATTERN.finditer(code):
            snippet = match.group(0)
            start_line = code[:match.start()].count("\n")
            end_line = start_line + snippet.count("\n")
            comment_texts.append(snippet)
            for idx in range(start_line, end_line + 1):
                comment_line_indices.add(idx)

        for idx, line in enumerate(lines):
            stripped = line.strip()
            if not stripped or idx in comment_line_indices:
                continue
            # Check for # outside quotes
            in_single = False
            in_double = False
            escaped = False
            comment_pos = -1
            for pos, ch in enumerate(line):
                if escaped:
                    escaped = False
                    continue
                if ch == "\\":
                    escaped = True
                    continue
                if ch == "'" and not in_double:
                    in_single = not in_single
                elif ch == '"' and not in_single:
                    in_double = not in_double
                elif ch == "#" and not in_single and not in_double:
                    comment_pos = pos
                    break
            if comment_pos != -1:
                comment_texts.append(line[comment_pos:])
                comment_line_indices.add(idx)
                if line[:comment_pos].strip():
                    code_line_indices.add(idx)
            else:
                code_line_indices.add(idx)
    else:
        for match in CPP_STYLE_COMMENT_OR_STRING.finditer(code):
            comment_part = match.group(2)
            if comment_part:
                comment_texts.append(comment_part)
                start_line = code[:match.start()].count("\n")
                end_line = start_line + comment_part.count("\n")
                for idx in range(start_line, end_line + 1):
                    comment_line_indices.add(idx)

        stripped_code = _strip_comments(code, language)
        for idx, line in enumerate(stripped_code.splitlines()):
            if line.strip():
                code_line_indices.add(idx)

    return len(code_line_indices), len(comment_line_indices), comment_texts


def _infer_language(code: str) -> str:
    """Heuristically detect Python vs C-style comment syntax when language is omitted."""
    if re.search(r'^\s*#\s*(?:include|define|pragma|if|ifdef|ifndef)\b', code, re.MULTILINE):
        return "cpp"
    if re.search(r'^\s*(?:def|class)\s+\w+\s*\(.*\)\s*:', code, re.MULTILINE) or re.search(r'^\s*elif\b', code, re.MULTILINE):
        return "python"
    if ";" in code or "{" in code:
        return "cpp"
    if re.search(r'^\s*#', code, re.MULTILINE):
        return "python"
    return "cpp"


def _strip_comments(code: str, language: str) -> str:
    """Remove comments and standalone Python docstrings while keeping string literals."""
    lang = (language or "").strip().lower() or _infer_language(code)
    if lang == "python":
        def _replace_py(match: re.Match[str]) -> str:
            quoted = match.group(1)
            if quoted is not None:
                if quoted.startswith('"""') or quoted.startswith("'''"):
                    # Preserve newline count, treat triple-quoted block as docstring if standalone
                    prefix = code[:match.start()].rstrip(" \t")
                    if not prefix or prefix.endswith("\n") or prefix.endswith(":"):
                        return "\n" * quoted.count("\n")
                return quoted
            return ""

        return PY_COMMENT_OR_STRING.sub(_replace_py, code)

    def _replace_c(match: re.Match[str]) -> str:
        quoted = match.group(1)
        if quoted is not None:
            return quoted
        comment = match.group(2) or ""
        return "\n" * comment.count("\n")

    return CPP_STYLE_COMMENT_OR_STRING.sub(_replace_c, code)


def _normalize_tokens(code: str, language: str) -> list[str]:
    """Strip comments/whitespace and normalize identifiers/literals into structural tokens."""
    cleaned = _strip_comments(code, language)
    tokens: list[str] = []
    for match in TOKEN_PATTERN.finditer(cleaned):
        kind = match.lastgroup
        value = match.group(0)
        if kind == "STRING":
            tokens.append("STR")
        elif kind == "NUMBER":
            tokens.append("NUM")
        elif kind == "IDENT":
            if value in STRUCTURAL_KEYWORDS or value.lower() in STRUCTURAL_KEYWORDS:
                tokens.append(value.lower())
            else:
                tokens.append("ID")
        elif kind == "OP":
            tokens.append(value)
    return tokens


def compute_local_style_score(code: str, language: str) -> dict[str, Any]:
    """Detect AI-generated competitive programming tells locally and score 0-100."""
    if not code or not code.strip():
        return {"style_score": 0, "signals": []}

    score = 0
    signals: list[str] = []

    code_lines, comment_lines, comment_texts = _extract_comments_and_code_lines(code, language)
    total_meaningful = max(code_lines + comment_lines, 1)
    comment_ratio = comment_lines / max(code_lines, 1)

    # 1. Comment-to-code ratio (adjusted gently for long multi-function submissions >= 80 lines)
    is_long_file = code_lines >= 80
    if comment_lines >= (8 if is_long_file else 4) and comment_ratio >= (0.50 if is_long_file else 0.45):
        score += 32
        signals.append(f"Very high comment-to-code ratio ({comment_lines} comment lines vs {code_lines} code lines)")
    elif comment_lines >= (5 if is_long_file else 3) and comment_ratio >= (0.30 if is_long_file else 0.25):
        score += 22
        signals.append(f"Elevated comment-to-code ratio ({comment_lines} comment lines vs {code_lines} code lines)")
    elif comment_lines >= (4 if is_long_file else 2) and comment_ratio >= (0.18 if is_long_file else 0.14):
        score += 12
        signals.append("Multiple explanatory comments unusual for timed contests")

    # 2. Textbook docstrings & LLM explanation phrasing
    joined_comments = "\n".join(comment_texts)
    has_triple_docstring = bool(DOCSTRING_PATTERN.search(code)) if (language or "").lower() == "python" else False
    has_javadoc = bool(re.search(r'/\*\*[\s\S]*?@(?:param|return|throws|brief)\b', code))
    ai_phrase_hits = sum(len(pat.findall(joined_comments)) for pat in AI_PHRASE_PATTERNS)

    if has_triple_docstring or has_javadoc:
        score += 22
        signals.append("Textbook function/module docstring formatting detected")
    if ai_phrase_hits >= 2:
        score += 18
        signals.append("LLM-style pedagogical phrasing in comments (e.g., Step X, Time/Space Complexity, Edge cases)")
    elif ai_phrase_hits == 1:
        score += 10
        signals.append("Explanatory complexity/step annotation in comments")

    # 3. Overly verbose enterprise naming uniformity
    stripped = _strip_comments(code, language)
    identifiers = [
        tok for tok in re.findall(r'\b[A-Za-z_][A-Za-z0-9_]*\b', stripped)
        if tok not in STRUCTURAL_KEYWORDS and tok.lower() not in STRUCTURAL_KEYWORDS
    ]
    unique_idents = set(identifiers)
    if len(unique_idents) >= 4:
        avg_len = sum(len(ident) for ident in unique_idents) / len(unique_idents)
        long_idents = [ident for ident in unique_idents if len(ident) >= 14]
        multi_word_idents = [
            ident for ident in unique_idents
            if ident.count("_") >= 2 or len(re.findall(r'[a-z][A-Z]', ident)) >= 2
        ]
        long_ratio = len(long_idents) / len(unique_idents)
        multi_word_ratio = len(multi_word_idents) / len(unique_idents)

        if avg_len >= 11.5 and multi_word_ratio >= 0.45:
            score += 24
            signals.append(f"Overly verbose enterprise identifier uniformity (avg length {avg_len:.1f} chars)")
        elif (avg_len >= 9.0 and long_ratio >= 0.30) or len(multi_word_idents) >= 4:
            score += 15
            signals.append(f"Verbose multi-word naming style rare in speed-coded submissions (avg {avg_len:.1f} chars)")

    # 4. Defensive boilerplate rare in timed contests
    defensive_hits = 0
    for pattern, label in DEFENSIVE_PATTERNS:
        if pattern.search(stripped):
            defensive_hits += 1
            if defensive_hits <= 3:
                signals.append(label)
    if defensive_hits > 0:
        score += min(28, defensive_hits * 11)

    # 5. ChatGPT-style blank-line paragraphing inside functions/blocks
    non_empty_lines = [ln for ln in code.splitlines() if ln.strip()]
    indented_blank_gaps = 0
    lines_list = code.splitlines()
    for idx in range(1, len(lines_list) - 1):
        if not lines_list[idx].strip():
            prev_line = lines_list[idx - 1]
            next_line = lines_list[idx + 1]
            if prev_line.strip() and next_line.strip():
                prev_indent = len(prev_line) - len(prev_line.lstrip(" \t"))
                next_indent = len(next_line) - len(next_line.lstrip(" \t"))
                if prev_indent > 0 and next_indent > 0:
                    indented_blank_gaps += 1
    if indented_blank_gaps >= (6 if is_long_file else 3) or (len(non_empty_lines) <= 25 and indented_blank_gaps >= 2):
        score += 14
        signals.append(f"ChatGPT-style blank-line paragraphing inside code blocks ({indented_blank_gaps} gaps)")

    # 6. Subtle structural cleanliness signal: extremely uniform formatting with zero short CP names
    if len(unique_idents) >= 5 and total_meaningful >= 12:
        short_cp_idents = [ident for ident in unique_idents if len(ident) <= 3]
        if not short_cp_idents and score > 0:
            score += 8
            signals.append("Zero terse competitive-programming variable names (e.g., i, n, dp, ans)")

    final_score = max(0, min(100, int(round(score))))
    return {
        "style_score": final_score,
        "signals": signals,
    }


C_TYPE_WORDS = {
    "void", "int", "long", "short", "char", "float", "double", "bool",
    "unsigned", "signed", "auto", "const", "size_t", "struct",
}

BRACE_COMPACT_TOKEN_RE = re.compile(
    r"""
    (?P<COMMENT>//[^\n]*|/\*[\s\S]*?\*/)
    | (?P<STRING>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)
    | (?P<MULTI><<=|>>=|->\*|\.\.\.|<<|>>|<=|>=|==|!=|&&|\|\||\+=|-=|\*=|/=|%=|\+\+|--|->|::|=>)
    | (?P<NUMBER>\b(?:0[xXbBoO][0-9A-Fa-f_]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?:[uUlLfF]+)?\b)
    | (?P<WORD>\b[A-Za-z_$][A-Za-z0-9_$]*\b)
    | (?P<SINGLE>[+\-*/%<>=!&|^~?:;.,(){}\[\]#])
    """,
    re.VERBOSE,
)

PY_COMPACT_TOKEN_RE = re.compile(
    r"""
    (?P<COMMENT>\#[^\n]*)
    | (?P<STRING>\x22{3}[\s\S]*?\x22{3}|'{3}[\s\S]*?'{3}|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')
    | (?P<MULTI>//=?|\*\*=|<<=|>>=|<<|>>|<=|>=|==|!=|\+=|-=|\*=|/=|%=|&=|\|=|\^=|@=|:=|->|\*\*)
    | (?P<NUMBER>\b(?:0[xXbBoO][0-9A-Fa-f_]+|\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)(?:[jJ])?\b)
    | (?P<WORD>\b[A-Za-z_][A-Za-z0-9_]*\b)
    | (?P<SINGLE>[+\-*/%<>=!&|^~?:;.,(){}\[\]@])
    """,
    re.VERBOSE,
)


def _normalize_indent_to_two(lines: list[str]) -> list[str]:
    """Scale indentation proportionally down to 2-space units without breaking structure."""
    expanded = [ln.replace("\t", "  ").rstrip() for ln in lines]
    positive_indents = [
        len(ln) - len(ln.lstrip(" "))
        for ln in expanded
        if ln.strip() and (len(ln) - len(ln.lstrip(" "))) > 0
    ]
    if not positive_indents:
        return expanded

    min_indent = min(positive_indents)
    if min_indent <= 2:
        return expanded

    result: list[str] = []
    for ln in expanded:
        if not ln.strip():
            result.append("")
            continue
        spaces = len(ln) - len(ln.lstrip(" "))
        new_spaces = max(0, int(round(spaces * 2 / min_indent)))
        result.append((" " * new_spaces) + ln.lstrip(" "))
    return result


def _compact_brace_line(content: str) -> str:
    """Compact horizontal spacing on a single non-preprocessor C/C++/Java/JS line safely."""
    if not content or content.startswith("#"):
        return content

    tokens = [(m.lastgroup, m.group(0)) for m in BRACE_COMPACT_TOKEN_RE.finditer(content)]
    if not tokens:
        return content

    template_containers = {
        "vector", "map", "unordered_map", "set", "unordered_set", "multiset",
        "multimap", "pair", "queue", "deque", "stack", "priority_queue",
        "array", "tuple", "List", "Map", "Set", "HashMap", "TreeMap", "HashSet",
        "ArrayList", "LinkedList", "Queue", "Deque", "static_cast",
        "dynamic_cast", "reinterpret_cast", "const_cast",
    }

    out: list[str] = []
    template_depth = 0
    prev_kind: str | None = None
    prev_val: str = ""

    for idx, (kind, val) in enumerate(tokens):
        if idx == 0:
            out.append(val)
            prev_kind, prev_val = kind, val
            continue

        need_space = False

        # Never merge adjacent alphanumeric/number/underscore tokens
        if prev_kind in ("WORD", "NUMBER") and kind in ("WORD", "NUMBER"):
            need_space = True
        # Keep space between keyword/ident and string literal (e.g. `return "YES"`, except C++ prefixes R/u8/L)
        elif prev_kind == "WORD" and kind == "STRING" and prev_val not in ("R", "L", "u", "U", "u8"):
            need_space = True
        # Keep space after Java/JS array brackets before identifier (`String[] args`)
        elif prev_val == "]" and kind == "WORD":
            need_space = True
        # Preserve comment separation
        elif kind == "COMMENT" or prev_kind == "COMMENT":
            need_space = True
        # Keep 1 space before opening block brace after ')' or keyword/class/struct name
        elif val == "{" and (prev_val == ")" or prev_kind == "WORD"):
            need_space = True
        # Keep 1 space after `return`/`case`/`throw`/`else` when followed by unary/symbol
        elif prev_kind == "WORD" and prev_val in ("return", "case", "throw", "else", "delete", "new") and (
            kind != "SINGLE" or val in ("-", "+", "!", "~", "*", "&", "{")
        ):
            need_space = True
        # Keep `int *p` spacing around pointer `*` after C type keywords
        elif val == "*" and prev_kind == "WORD" and prev_val in C_TYPE_WORDS:
            need_space = True
        elif prev_val == "*" and kind == "WORD" and idx >= 2 and tokens[idx - 2][1] in C_TYPE_WORDS:
            need_space = False
        # Track template angle brackets like `vector<int> a` / `vector<pair<int,int>> a`
        elif val == "<" and prev_kind == "WORD" and (prev_val in template_containers or prev_val[0].isupper()):
            template_depth += 1
        elif prev_val in (">", ">>") and template_depth > 0:
            template_depth = max(0, template_depth - len(prev_val))
            if kind == "WORD":
                need_space = True
        # Prevent adjacent operator tokens from fusing into comments or multi-char operators
        elif (prev_val == "/" and val in ("*", "/")) or (prev_val == "*" and val == "/"):
            need_space = True
        elif prev_val in ("+", "-", "<", ">", "=", "!", "&", "|") and prev_val == val:
            need_space = True
        elif prev_val in ("+", "-", "*", "/", "%", "<", ">", "!", "=", "&", "|", "^") and val == "=":
            need_space = True
        elif prev_val == "-" and val == ">":
            need_space = True

        out.append((" " if need_space else "") + val)
        prev_kind, prev_val = kind, val

    return "".join(out)


def _compact_python_line(content: str) -> str:
    """Compact horizontal spacing on a single Python line while keeping all keywords/syntax safe."""
    if not content or content.startswith("#"):
        return content

    tokens = [(m.lastgroup, m.group(0)) for m in PY_COMPACT_TOKEN_RE.finditer(content)]
    if not tokens:
        return content

    py_keywords = {
        "if", "elif", "else", "for", "while", "in", "is", "not", "and", "or",
        "return", "yield", "def", "class", "with", "as", "from", "import",
        "lambda", "assert", "raise", "del", "pass", "break", "continue",
        "global", "nonlocal", "async", "await", "try", "except", "finally",
    }

    out: list[str] = []
    prev_kind: str | None = None
    prev_val: str = ""

    for idx, (kind, val) in enumerate(tokens):
        if idx == 0:
            out.append(val)
            prev_kind, prev_val = kind, val
            continue

        need_space = False
        if prev_kind in ("WORD", "NUMBER") and kind in ("WORD", "NUMBER"):
            need_space = True
        elif kind == "COMMENT" or prev_kind == "COMMENT":
            need_space = True
        elif prev_val in py_keywords and val not in ("(", ":", "[", ".", ","):
            need_space = True
        elif val in py_keywords and prev_val not in ("(", "[", "{", ",", ":"):
            need_space = True
        elif prev_kind == "WORD" and kind == "STRING" and prev_val not in ("f", "r", "b", "u", "fr", "rf", "br", "rb", "F", "R", "B", "U"):
            need_space = True
        elif prev_val in ("+", "-", "<", ">", "=", "!", "&", "|", "*", "/") and prev_val == val:
            need_space = True
        elif prev_val in ("+", "-", "*", "/", "%", "<", ">", "!", "=", "&", "|", "^", "@") and val == "=":
            need_space = True

        out.append((" " if need_space else "") + val)
        prev_kind, prev_val = kind, val

    return "".join(out)


def compact_code_formatting(code: str, language: str) -> str:
    """Strip ChatGPT-style blank-line padding and extra spaces while preserving valid syntax."""
    if not code or not code.strip():
        return code

    lang = (language or "").strip().lower()
    raw_lines = _normalize_indent_to_two(code.splitlines())

    compacted_lines: list[str] = []
    brace_depth = 0
    for idx, line in enumerate(raw_lines):
        stripped = line.strip()
        if not stripped:
            if not compacted_lines or not compacted_lines[-1].strip():
                continue
            if lang == "python":
                next_non_empty = next((ln for ln in raw_lines[idx + 1:] if ln.strip()), "")
                if next_non_empty.startswith(("def ", "class ")) and not compacted_lines[-1].startswith(("import ", "from ")):
                    compacted_lines.append("")
                continue
            else:
                if brace_depth > 0:
                    continue
                continue

        indent = line[: len(line) - len(line.lstrip(" "))]
        if lang == "python":
            formatted_body = _compact_python_line(stripped)
        else:
            formatted_body = _compact_brace_line(stripped)
            brace_depth += stripped.count("{") - stripped.count("}")
            brace_depth = max(0, brace_depth)

        compacted_lines.append(f"{indent}{formatted_body}")

    while compacted_lines and not compacted_lines[0].strip():
        compacted_lines.pop(0)
    while compacted_lines and not compacted_lines[-1].strip():
        compacted_lines.pop()

    result = "\n".join(compacted_lines)

    # Safety net for Python: verify AST validity before returning compacted lines
    if lang == "python":
        try:
            ast.parse(result)
        except SyntaxError:
            fallback_lines = [ln for ln in raw_lines if ln.strip()]
            fallback = "\n".join(fallback_lines)
            try:
                ast.parse(fallback)
                return fallback
            except SyntaxError:
                return code.strip()

    return result



def _ngram_jaccard(tokens_a: list[str], tokens_b: list[str], k: int = 5) -> float:
    """Order-independent normalized k-gram Jaccard similarity to catch reordered blocks."""
    eff_k = min(k, len(tokens_a), len(tokens_b))
    if eff_k <= 0:
        return 0.0
    grams_a = {tuple(tokens_a[i : i + eff_k]) for i in range(len(tokens_a) - eff_k + 1)}
    grams_b = {tuple(tokens_b[i : i + eff_k]) for i in range(len(tokens_b) - eff_k + 1)}
    union = grams_a | grams_b
    if not union:
        return 0.0
    return len(grams_a & grams_b) / len(union)


def compute_structural_similarity(original_code: str, generated_code: str, language: str = "") -> int:
    """Return 0-100 hybrid structural similarity blending SequenceMatcher and 5-gram Jaccard."""
    tokens_a = _normalize_tokens(original_code or "", language)
    tokens_b = _normalize_tokens(generated_code or "", language)

    if not tokens_a and not tokens_b:
        return 100
    if not tokens_a or not tokens_b:
        return 0

    seq_ratio = difflib.SequenceMatcher(None, tokens_a, tokens_b).ratio()
    jaccard_ratio = _ngram_jaccard(tokens_a, tokens_b, k=5)
    blended = 0.50 * seq_ratio + 0.50 * jaccard_ratio
    return max(0, min(100, int(round(blended * 100))))


def compute_max_similarity(
    candidate_code: str,
    reference_codes: list[str],
    language: str = "",
) -> tuple[int, int]:
    """Return (similarity_to_first_ref, max_similarity_across_all_refs) for anti-repetition."""
    valid_refs = [ref for ref in reference_codes if ref and ref.strip()]
    if not valid_refs:
        return 0, 0
    scores = [compute_structural_similarity(ref, candidate_code, language) for ref in valid_refs]
    return scores[0], max(scores)
