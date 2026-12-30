import ast
import contextlib
import difflib
import io
import json
import re
import sys
import traceback


def trace_value(value, depth=0):
    if type(value) in (type(None), bool, int, float, complex, str):
        rendered = repr(value)
        return rendered if len(rendered) <= 120 else rendered[:117] + "..."
    if depth >= 2:
        return f"<{type(value).__name__}>"
    if type(value) in (list, tuple, set, frozenset):
        values = [trace_value(item, depth + 1) for item in list(value)[:8]]
        suffix = ", ..." if len(value) > 8 else ""
        opening, closing = ("[", "]") if type(value) is list else ("(", ")") if type(value) is tuple else ("{", "}")
        return opening + ", ".join(values) + suffix + closing
    if type(value) is dict:
        values = [f"{trace_value(key, depth + 1)}: {trace_value(item, depth + 1)}"
                  for key, item in list(value.items())[:8]]
        suffix = ", ..." if len(value) > 8 else ""
        return "{" + ", ".join(values) + suffix + "}"
    return f"<{type(value).__name__}>"


def replace_node(text, node, replacement):
    if node.lineno != node.end_lineno:
        return None
    lines = text.splitlines(keepends=True)
    line = lines[node.lineno - 1].encode("utf-8")
    lines[node.lineno - 1] = (
        line[:node.col_offset] + replacement.encode("utf-8") + line[node.end_col_offset:]
    ).decode("utf-8")
    return "".join(lines)


def suggestion(text, candidate, title, explanation):
    if not candidate or candidate == text:
        return None
    try:
        ast.parse(candidate, filename="main.py")
    except SyntaxError as candidate_error:
        try:
            ast.parse(text, filename="main.py")
        except SyntaxError as original_error:
            if not (candidate_error.lineno and original_error.lineno
                    and (candidate_error.lineno > original_error.lineno
                         or (candidate_error.lineno == original_error.lineno
                             and candidate_error.msg == original_error.msg))):
                return None
        else:
            return None
    return {"title": title, "explanation": explanation, "code": candidate}


def find_logic_notices(tree, text):
    notices = []
    for function in ast.walk(tree):
        if not isinstance(function, (ast.FunctionDef, ast.AsyncFunctionDef)):
            continue
        if not re.search(r"(?:highest|maximum|max)", function.name, re.IGNORECASE):
            continue
        for node in ast.walk(function):
            if not isinstance(node, ast.If) or not isinstance(node.test, ast.Compare):
                continue
            test = node.test
            if (len(test.ops) != 1 or not isinstance(test.ops[0], (ast.Lt, ast.Gt))
                    or not isinstance(test.comparators[0], ast.Name)):
                continue
            accumulator = test.comparators[0].id
            if not re.search(r"(?:highest|maximum|max)", accumulator, re.IGNORECASE):
                continue
            if any(isinstance(item, ast.Assign) and any(
                isinstance(target, ast.Name) and target.id == accumulator for target in item.targets
            ) for item in node.body):
                if isinstance(test.ops[0], ast.Lt):
                    left = ast.get_source_segment(text, test.left)
                    candidate = replace_node(text, test, f"{left} > {accumulator}") if left else None
                    notices.append({
                        "line": node.lineno,
                        "message": f"Possible logic issue: {function.name} updates {accumulator} when a value is smaller. "
                        "If you intend to find the largest value, check the comparison direction. "
                        "Starting at 0 can also give the wrong answer for all-negative lists; consider the first item "
                        "and decide how to handle an empty list.",
                        "suggestion": suggestion(text, candidate, "Consider reversing the comparison",
                                                 "If you want the largest value, compare with > instead of <. "
                                                 "This does not fix a starting value of 0 for all-negative lists; "
                                                 "also decide how to handle empty inputs."),
                    })
                elif any(
                    isinstance(item, ast.Assign)
                    and any(isinstance(target, ast.Name) and target.id == accumulator for target in item.targets)
                    and isinstance(item.value, ast.Constant)
                    and type(item.value.value) is int and item.value.value == 0
                    for item in function.body
                ):
                    notices.append({
                        "line": node.lineno,
                        "message": f"Double-check {accumulator}'s starting value: 0 can give the wrong maximum "
                        "for all-negative lists. Consider starting with the first item and decide how to handle an empty list.",
                    })
    return notices


def index_loops(tree):
    for loop in ast.walk(tree):
        if not isinstance(loop, ast.For) or not isinstance(loop.target, ast.Name):
            continue
        call = loop.iter
        if not (isinstance(call, ast.Call) and isinstance(call.func, ast.Name)
                and call.func.id == "range" and len(call.args) == 1):
            continue
        bound = call.args[0]
        if not (isinstance(bound, ast.BinOp) and isinstance(bound.op, ast.Add)
                and isinstance(bound.right, ast.Constant) and type(bound.right.value) is int
                and bound.right.value == 1
                and isinstance(bound.left, ast.Call) and isinstance(bound.left.func, ast.Name)
                and bound.left.func.id == "len" and len(bound.left.args) == 1
                and isinstance(bound.left.args[0], ast.Name)):
            continue
        name = bound.left.args[0].id
        for statement in loop.body:
            for node in ast.walk(statement):
                if (isinstance(node, ast.Subscript) and isinstance(node.value, ast.Name)
                        and node.value.id == name and isinstance(node.slice, ast.Name)
                        and node.slice.id == loop.target.id):
                    yield loop, bound, name, node


def index_suggestion(text, bound, name):
    left = ast.get_source_segment(text, bound.left)
    candidate = replace_node(text, bound, left) if left else None
    return suggestion(text, candidate, "Stop at the last valid index",
                      f"range(len({name}) + 1) can reach an index past the end. "
                      f"If every iteration accesses {name}, consider range(len({name})).")


def parse_valid_prefix(text, error_line):
    lines = text.splitlines(keepends=True)
    end = max(0, min(len(lines), (error_line or 1) - 1))
    for _ in range(25):
        if end <= 0:
            break
        try:
            return ast.parse("".join(lines[:end]), filename="main.py")
        except SyntaxError as error:
            end = min(end - 1, (error.lineno or end) - 1)
    return None


def zero_division_change(text, tree, node, condition, variables, title, explanation):
    if isinstance(node.left, ast.Name):
        numerator = variables.get(node.left.id)
    elif isinstance(node.left, ast.Constant):
        numerator = node.left.value
    else:
        return None
    if type(numerator) not in (int, float, complex):
        return None

    targets = []
    for statement in ast.walk(tree):
        if isinstance(statement, (ast.Assign, ast.AnnAssign, ast.Return)):
            value = statement.value
        elif (isinstance(statement, ast.Expr) and isinstance(statement.value, ast.Call)
              and isinstance(statement.value.func, ast.Name) and statement.value.func.id == "print"
              and "print" not in variables and len(statement.value.args) == 1
              and not statement.value.keywords):
            value = statement.value.args[0]
        else:
            continue
        if value is node:
            targets.append(value)
        elif (isinstance(value, ast.Call) and isinstance(value.func, ast.Name)
              and value.func.id == "round" and "round" not in variables
              and len(value.args) in (1, 2) and value.args[0] is node
              and (len(value.args) == 1 or isinstance(value.args[1], ast.Constant))
              and not value.keywords):
            targets.append(value)

    if len(targets) != 1:
        return None
    original = ast.get_source_segment(text, targets[0])
    candidate = replace_node(text, targets[0], f"({original} if {condition} else None)") if original else None
    return suggestion(text, candidate, title, explanation + " This change uses None when the divisor is zero. "
                      "Check that None is appropriate and that later code can handle it.")


def zero_division_guidance(text, tree, user_frame, line):
    operations = [
        node for node in ast.walk(tree)
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Div, ast.FloorDiv, ast.Mod))
        and node.lineno <= line <= node.end_lineno
    ]
    if len(operations) != 1:
        return None

    node = operations[0]
    divisor = node.right
    variables = {**user_frame.f_globals, **user_frame.f_locals}
    numerator = ast.get_source_segment(text, node.left) if isinstance(node.left, (ast.Name, ast.Constant)) else "numerator"
    operator = "/" if isinstance(node.op, ast.Div) else "//" if isinstance(node.op, ast.FloorDiv) else "%"
    if isinstance(divisor, ast.Constant) and type(divisor.value) in (int, float, complex) and divisor.value == 0:
        return {
            "title": "Check the divisor",
            "explanation": "The divisor is literally zero. Replace it with the intended nonzero value, or change the logic to handle the zero case. The correct choice depends on your program.",
        }
    if (isinstance(divisor, ast.Name) and divisor.id in variables
            and type(variables[divisor.id]) in (int, float, complex) and variables[divisor.id] == 0):
        name = divisor.id
        explanation = f"{name} was zero in this run. Check how it gets its value and decide what should happen when it is zero."
        change = zero_division_change(text, tree, node, f"{name} != 0", variables, "Handle a zero divisor", explanation)
        if change:
            return change
        return {
            "title": "Handle a zero divisor",
            "explanation": explanation,
            "example": f"if {name} != 0:\n    result = {numerator} {operator} {name}\nelse:\n    result = None  # Choose the right behavior for your program",
        }

    if (isinstance(divisor, ast.Call) and isinstance(divisor.func, ast.Name)
            and divisor.func.id == "len" and "len" not in variables and len(divisor.args) == 1
            and not divisor.keywords and isinstance(divisor.args[0], ast.Name)):
        name = divisor.args[0].id
        value = variables.get(name)
        if type(value) in (list, tuple, dict, str, bytes, bytearray, set, frozenset, range) and len(value) == 0:
            explanation = f"len({name}) was zero because {name} was empty in this run. Decide what your program should return or do for an empty collection."
            change = zero_division_change(text, tree, node, name, variables, "Handle an empty collection", explanation)
            if change:
                return change
            return {
                "title": "Handle an empty collection",
                "explanation": explanation,
                "example": f"if {name}:\n    result = {numerator} {operator} len({name})\nelse:\n    result = None  # Choose the right behavior for your program",
            }
    return None


def lookup_suggestion(text, error, tree, user_frame, line):
    lookups = [
        node for node in ast.walk(tree)
        if isinstance(node, ast.Subscript) and node.lineno <= line <= node.end_lineno
    ]
    if len(lookups) != 1:
        return None
    node = lookups[0]
    if not isinstance(node.ctx, ast.Load) or not isinstance(node.value, ast.Name):
        return None

    variables = {**user_frame.f_globals, **user_frame.f_locals}
    if node.value.id not in variables:
        return None
    container = variables[node.value.id]
    if isinstance(node.slice, ast.Name) and node.slice.id in variables:
        key = variables[node.slice.id]
    elif isinstance(node.slice, ast.Constant):
        key = node.slice.value
    elif (isinstance(node.slice, ast.UnaryOp) and isinstance(node.slice.op, ast.USub)
          and isinstance(node.slice.operand, ast.Constant) and type(node.slice.operand.value) is int):
        key = -node.slice.operand.value
    else:
        return None
    key_text = ast.get_source_segment(text, node.slice)
    if not key_text:
        return None

    if (isinstance(error, KeyError) and type(container) is dict
            and type(key) in (str, int, float, bool, bytes, type(None))
            and all(type(item) in (str, int, float, bool, bytes, type(None)) for item in container)
            and len(error.args) == 1 and type(error.args[0]) in (str, int, float, bool, bytes, type(None))
            and (error.args[0] is key or error.args[0] == key)
            and key not in container):
        candidate = replace_node(text, node, f"{node.value.id}.get({key_text})")
        return suggestion(text, candidate, "Handle a missing key",
                          f"This lookup uses None when {key_text} is missing from {node.value.id}. "
                          "Check that None is appropriate and that later code can handle it.")

    if (isinstance(error, IndexError) and type(container) in (list, tuple, str, bytes, bytearray, range)
            and type(key) is int and "len" not in variables
            and not -len(container) <= key < len(container)):
        name = node.value.id
        access = ast.get_source_segment(text, node)
        candidate = replace_node(text, node, f"({access} if -len({name}) <= {key_text} < len({name}) else None)")
        return suggestion(text, candidate, "Check the index before reading",
                          f"This lookup uses None when {key_text} is outside the valid range of {name}. "
                          "Check that None is appropriate and that later code can handle it.")
    return None


def suggest_fix(text, error, tree, user_frame):
    lines = text.splitlines(keepends=True)
    if isinstance(error, SyntaxError) and error.msg == "expected ':'" and error.lineno:
        index = error.lineno - 1
        if index < len(lines):
            line = lines[index]
            body = line.rstrip("\r\n")
            ending = line[len(body):]
            if (re.match(r"^\s*(?:if|elif|else|for|while|def|class|try|except|finally|with|match|case)\b", body)
                    and "#" not in body and not body.rstrip().endswith(":")):
                lines[index] = body.rstrip() + ":" + ending
                return suggestion(text, "".join(lines), "Add the missing colon",
                                  "Python uses a colon to start this block. Check the indentation underneath it too.")

    if tree is None or user_frame is None:
        return None
    line = user_frame.f_lineno
    if isinstance(error, ZeroDivisionError):
        return zero_division_guidance(text, tree, user_frame, line)
    if isinstance(error, IndexError):
        for _, bound, name, node in index_loops(tree):
            if node.lineno == line:
                return index_suggestion(text, bound, name)
    if isinstance(error, (IndexError, KeyError)):
        return lookup_suggestion(text, error, tree, user_frame, line)

    if isinstance(error, TypeError) and "concatenate" in str(error):
        for node in ast.walk(tree):
            if not (isinstance(node, ast.BinOp) and isinstance(node.op, ast.Add)
                    and node.lineno <= line <= node.end_lineno):
                continue
            for string_part, other in ((node.left, node.right), (node.right, node.left)):
                if (isinstance(string_part, ast.Constant) and isinstance(string_part.value, str)
                        and isinstance(other, ast.Name)
                        and type(user_frame.f_locals.get(other.id)) in (int, float, bool)):
                    candidate = replace_node(text, other, f"str({other.id})")
                    return suggestion(text, candidate, "Convert the value to text",
                                      f"{other.id} is a number or boolean in this run. "
                                      "Convert it to text before joining it to a string.")

    if isinstance(error, NameError) and getattr(error, "name", None):
        missing = error.name
        choices = set(user_frame.f_locals) | set(user_frame.f_globals)
        matches = difflib.get_close_matches(missing, choices, n=2, cutoff=0.75)
        if len(matches) == 1:
            for node in ast.walk(tree):
                if (isinstance(node, ast.Name) and isinstance(node.ctx, ast.Load)
                        and node.id == missing and node.lineno == line):
                    candidate = replace_node(text, node, matches[0])
                    return suggestion(text, candidate, "Check the variable name",
                                      f"Did you mean {matches[0]}? Check that it is the value you intended.")
    return None


payload = json.loads(globals()["payload_json"])
source = payload["code"]
result = {"kind": "success", "type": "", "message": "", "line": None, "traceback": "", "output": "", "ast": None, "executed": False, "suggestion": None, "notices": [], "issues": [], "tests": [], "trace": [], "traceTruncated": False}
output = io.StringIO()
blocked_modules = {"os", "sys", "subprocess", "socket", "shutil", "pathlib", "requests", "ctypes", "js", "pyodide", "micropip"}
blocked_calls = {"open", "eval", "exec", "__import__"}
tree = None
trace_truncated = [False]

try:
    tree = ast.parse(source, filename="main.py")
    result["ast"] = ast.dump(tree, include_attributes=False)
    for node in ast.walk(tree):
        names = []
        if isinstance(node, ast.Import):
            names = [alias.name.split(".")[0] for alias in node.names]
        elif isinstance(node, ast.ImportFrom):
            names = [(node.module or "").split(".")[0]]
        if blocked_modules.intersection(names):
            raise PermissionError("This prototype does not allow importing " + ", ".join(sorted(blocked_modules.intersection(names))))
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in blocked_calls:
            raise PermissionError("This prototype does not allow calling " + node.func.id + "()")

    namespace = {"__name__": "__main__"}
    source_lines = source.splitlines()
    loop_regions = []
    for node in ast.walk(tree):
        if isinstance(node, (ast.For, ast.AsyncFor, ast.While)):
            targets = []
            if isinstance(node, (ast.For, ast.AsyncFor)):
                targets = [item.id for item in ast.walk(node.target) if isinstance(item, ast.Name)]
            loop_regions.append((node.lineno, node.end_lineno, targets))

    def capture_trace(frame, event, arg):
        if event != "line" or frame.f_code.co_filename != "main.py":
            return capture_trace
        if len(result["trace"]) >= 200:
            trace_truncated[0] = True
            sys.settrace(None)
            return None
        line_number = frame.f_lineno
        local_values = {
            name: value for name, value in frame.f_locals.items()
            if not name.startswith("__") and name != "__builtins__"
        }
        variables = [[name, trace_value(local_values[name])]
                     for name in sorted(local_values)[:20]]
        active_loop_names = {
            name for start, end, names in loop_regions
            if start < line_number <= end for name in names
        }
        loop_variables = [[name, trace_value(local_values[name])]
                          for name in sorted(active_loop_names) if name in local_values]
        result["trace"].append({
            "step": len(result["trace"]) + 1,
            "line": line_number,
            "source": source_lines[line_number - 1].strip() if 0 < line_number <= len(source_lines) else "",
            "variables": variables,
            "loopVariables": loop_variables,
        })
        return capture_trace

    result["executed"] = True
    with contextlib.redirect_stdout(output), contextlib.redirect_stderr(output):
        sys.settrace(capture_trace)
        try:
            exec(compile(tree, "main.py", "exec"), namespace)
            exercise = payload.get("exercise")
            if exercise == "class-averages":
                checks = [
                    ({"Maya": [80, 85, 90], "Leo": [70, 75], "Ari": []},
                     {"Maya": 85.0, "Leo": 72.5, "Ari": None}),
                    ({}, {}),
                    ({"Kim": [-3, 5], "Sam": [1, 2, 2]}, {"Kim": 1.0, "Sam": 1.67}),
                ]
                func = namespace.get("class_averages")
            elif exercise == "total":
                checks = [([3, 4, 5], 12), ([], 0), ([-2, 5], 3)]
                func = namespace.get("total_score")
            elif exercise == "even":
                checks = [(4, True), (3, False), (0, True)]
                func = namespace.get("is_even")
            elif exercise == "average":
                checks = [([2, 4, 6], 4), ([10], 10)]
                func = namespace.get("average")
            else:
                checks, func = [], None
            if checks:
                if not callable(func):
                    result.update(kind="logic", type="TestFailure", message="The expected exercise function was not found.")
                    given, expected = checks[0]
                    result["tests"].append({
                        "input": repr(given), "expected": repr(expected),
                        "actual": "Expected function not found", "passed": False,
                    })
                else:
                    for given, expected in checks:
                        actual = func(given)
                        passed = actual == expected
                        result["tests"].append({
                            "input": repr(given), "expected": repr(expected),
                            "actual": repr(actual), "passed": passed,
                        })
                        if not passed:
                            result.update(kind="logic", type="TestFailure", message=f"For input {given!r}, expected {expected!r}, but got {actual!r}.")
                            break
        finally:
            sys.settrace(None)
except Exception as error:
    sys.settrace(None)
    result["kind"] = "syntax" if isinstance(error, SyntaxError) else "runtime"
    result["type"] = type(error).__name__
    result["message"] = str(error)
    user_frame = None
    if isinstance(error, SyntaxError):
        result["line"] = error.lineno
    else:
        tb = error.__traceback__
        while tb:
            if tb.tb_frame.f_code.co_filename == "main.py":
                user_frame = tb.tb_frame
                result["line"] = tb.tb_lineno
            tb = tb.tb_next
    result["traceback"] = "".join(traceback.format_exception_only(type(error), error)).strip()
    result["suggestion"] = suggest_fix(source, error, tree, user_frame)

scan_tree = tree
if scan_tree is None and result["kind"] == "syntax":
    scan_tree = parse_valid_prefix(source, result["line"])
if scan_tree is not None:
    result["notices"] = find_logic_notices(scan_tree, source)
    seen_loops = set()
    for loop, bound, name, access in index_loops(scan_tree):
        if result["type"] == "IndexError" and access.lineno == result["line"]:
            continue
        if loop.lineno in seen_loops:
            continue
        seen_loops.add(loop.lineno)
        result["issues"].append({
            "line": loop.lineno, "type": "IndexError", "status": "possible",
            "message": f"This loop can access {name} past its last index if the indexed statement is reached. "
                       "Check whether the extra iteration is intentional.",
            "suggestion": index_suggestion(source, bound, name),
        })
    for notice in result["notices"]:
        result["issues"].append({**notice, "type": "LogicError", "status": "possible"})
if result["kind"] != "success":
    result["issues"].append({
        "line": result["line"], "type": result["type"], "status": "confirmed",
        "message": result["message"], "suggestion": result["suggestion"],
    })
result["issues"].sort(key=lambda issue: (issue["line"] is None, issue["line"] or 0))
result["output"] = output.getvalue()[:10000]
result["traceTruncated"] = trace_truncated[0]
json.dumps(result)
