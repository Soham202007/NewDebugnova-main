import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { loadPyodide } from 'pyodide';
import { exercises, evaluations } from './exercises.js';

const python = await loadPyodide();
const runner = await readFile(new URL('./runner.py', import.meta.url), 'utf8');

function run(code, exercise = '') {
  python.globals.set('payload_json', JSON.stringify({ code, exercise }));
  return JSON.parse(python.runPython(runner));
}

test('reports syntax and runtime exceptions with user line numbers', () => {
  const syntax = run('if True\n    print(1)');
  assert.equal(syntax.kind, 'syntax');
  assert.equal(syntax.type, 'SyntaxError');
  assert.equal(syntax.line, 1);
  assert.equal(syntax.executed, false);

  const runtime = run('x = 1\nprint(missing)');
  assert.equal(runtime.type, 'NameError');
  assert.equal(runtime.line, 2);
  assert.equal(runtime.executed, true);
});

test('captures real source-line and variable snapshots, including loop values', () => {
  const result = run('total = 0\nfor i in range(3):\n    total += i\nprint(total)');
  const loopSteps = result.trace.filter((step) => step.line === 3);
  assert.equal(result.executed, true);
  assert.equal(loopSteps.length, 3);
  assert.deepEqual(loopSteps.map((step) => step.loopVariables.find(([name]) => name === 'i')?.[1]), ['0', '1', '2']);
  assert.equal(loopSteps[0].source, 'total += i');
  assert.equal(loopSteps[2].variables.find(([name]) => name === 'total')?.[1], '1');
  assert.equal(result.traceTruncated, false);
});

test('bounds trace snapshots without interrupting program execution', () => {
  const result = run('i = 0\nwhile i < 205:\n    i += 1\nprint(i)');
  assert.equal(result.trace.length, 200);
  assert.equal(result.traceTruncated, true);
  assert.match(result.output, /205/);

  const syntax = run('if True\n    print(1)');
  assert.deepEqual(syntax.trace, []);
  assert.equal(syntax.traceTruncated, false);
});

test('exercise checks detect incorrect output and accept a correct function', () => {
  const incorrect = run('def is_even(n):\n    return n % 2 == 1', 'even');
  assert.equal(incorrect.kind, 'logic');
  assert.equal(incorrect.tests.length, 1);
  assert.equal(incorrect.tests[0].passed, false);
  assert.equal(incorrect.tests[0].expected, 'True');
  assert.equal(incorrect.tests[0].actual, 'False');

  const correct = run('def is_even(n):\n    return n % 2 == 0', 'even');
  assert.equal(correct.kind, 'success');
  assert.equal(correct.tests.length, 3);
  assert.equal(correct.tests.every((item) => item.passed), true);
  assert.ok(correct.trace.some((step) => step.line === 2
    && step.variables.some(([name, value]) => name === 'n' && value === '4')));
});

test('class report exercise detects both bugs and checks edge cases', () => {
  const example = exercises.find((item) => item.id === 'class-averages');
  assert.equal(run(example.code, example.id).type, 'IndexError');
  const firstFix = example.code.replace('range(len(scores) + 1)', 'range(len(scores))');
  assert.equal(run(firstFix, example.id).type, 'ZeroDivisionError');
  assert.equal(run(example.fix, example.id).kind, 'success');
  const wrongEmpty = example.fix.replace('if scores else None', 'if scores else 0');
  assert.equal(run(wrongEmpty, example.id).kind, 'logic');
  const wrongRounding = example.fix.replace('round(total / len(scores), 2)', 'round(total / len(scores))');
  assert.equal(run(wrongRounding, example.id).kind, 'logic');
});

test('proposes reviewable zero-division guards without silently changing program behavior', () => {
  const variable = run('divisor = 0\nprint(10 / divisor)');
  assert.equal(variable.type, 'ZeroDivisionError');
  assert.match(variable.suggestion.explanation, /divisor.*zero/i);
  assert.match(variable.suggestion.explanation, /None/);
  assert.match(variable.suggestion.code, /10 \/ divisor if divisor != 0 else None/);
  assert.equal(run(variable.suggestion.code).output.trim(), 'None');
  assert.equal(run(variable.suggestion.code.replace('divisor = 0', 'divisor = 2')).output.trim(), '5.0');

  const literal = run('print(4 / 0)');
  assert.match(literal.suggestion.explanation, /divisor is literally zero/i);
  assert.equal(literal.suggestion.code, undefined);
  const remainder = run('divisor = 0\nprint(10 % divisor)');
  assert.match(remainder.suggestion.code, /10 % divisor if divisor != 0 else None/);
  assert.equal(run(remainder.suggestion.code.replace('divisor = 0', 'divisor = 3')).output.trim(), '1');

  const example = exercises.find((item) => item.id === 'class-averages');
  const code = example.code.replace('range(len(scores) + 1)', 'range(len(scores))');
  const emptyList = run(code);
  assert.match(emptyList.suggestion.explanation, /len\(scores\).*empty/i);
  assert.match(emptyList.suggestion.code, /round\(total \/ len\(scores\), 2\) if scores else None/);
  assert.equal(run(emptyList.suggestion.code, example.id).kind, 'success');

  const ambiguous = run('x = 0\ny = 1\nprint(1 / x + 2 / y)');
  assert.equal(ambiguous.suggestion, null);
  const shadowed = run('len = lambda value: 0\nvalues = [1]\nprint(1 / len(values))');
  assert.equal(shadowed.suggestion, null);
  const sideEffect = run('def value():\n    print("called")\n    return 1\nx = 0\nprint(value() / x)');
  assert.equal(sideEffect.suggestion.code, undefined);
});

test('proposes applicable lookup guards for unrelated pasted programs', () => {
  const missingKey = run('record = {"name": "Ada"}\nprint(record["age"])');
  assert.equal(missingKey.type, 'KeyError');
  assert.match(missingKey.suggestion.code, /record\.get\("age"\)/);
  assert.match(missingKey.suggestion.explanation, /None/);
  assert.equal(run(missingKey.suggestion.code).output.trim(), 'None');
  assert.equal(run(missingKey.suggestion.code.replace('"name": "Ada"', '"age": 37')).output.trim(), '37');

  const badIndex = run('colors = ["red", "blue"]\nposition = 4\nprint(colors[position])');
  assert.equal(badIndex.type, 'IndexError');
  assert.match(badIndex.suggestion.code, /-len\(colors\) <= position < len\(colors\)/);
  assert.match(badIndex.suggestion.explanation, /None/);
  assert.equal(run(badIndex.suggestion.code).output.trim(), 'None');
  assert.equal(run(badIndex.suggestion.code.replace('position = 4', 'position = -1')).output.trim(), 'blue');

  const negative = run('numbers = [10, 20]\nprint(numbers[-3])');
  assert.equal(run(negative.suggestion.code.replace('numbers = [10, 20]', 'numbers = [10, 20, 30]')).output.trim(), '10');
});

test('does not offer lookup rewrites for ambiguous or side-effecting expressions', () => {
  assert.equal(run('a = {}\nb = {}\nprint(a["x"], b["y"])').suggestion, null);
  assert.equal(run('data = {}\ndata["count"] += 1').suggestion, null);
  assert.equal(run('def index():\n    return 3\nitems = [1]\nprint(items[index()])').suggestion, null);
  assert.equal(run('len = lambda x: 1\nitems = []\nprint(items[0])').suggestion, null);
});

test('logic evaluation examples remain matched to their exercises', () => {
  for (const item of evaluations.filter((entry) => entry.exercise)) {
    const result = run(item.code, item.exercise);
    assert.equal(result.kind, item.kind, item.name);
    assert.equal(result.type, item.type, item.name);
  }
});

test('all accuracy-check cases retain their expected diagnoses', () => {
  for (const item of evaluations) {
    const result = run(item.code, item.exercise || '');
    assert.equal(result.kind, item.kind, item.name);
    assert.equal(result.type, item.type, item.name);
  }
});

test('AST comparison ignores whitespace and comments, but detects code changes', () => {
  const original = run('x = 1');
  assert.equal(original.ast, run('x=1  # comment').ast);
  assert.notEqual(original.ast, run('x = 2').ast);
});

test('direct restricted operations are rejected before user code executes', () => {
  const result = run('import os');
  assert.equal(result.type, 'PermissionError');
  assert.equal(result.executed, false);
});

test('suggests incremental fixes for a program with multiple errors and flags a possible logic issue', () => {
  const code = `def calculate_average(numbers):
    total = 0

    for i in range(len(numbers) + 1):
        total += numbers[i]

    average = total / len(numbers)
    return average


def find_highest(numbers):
    highest = 0

    for num in numbers:
        if num < highest:
            highest = num

    return highest


marks = [75, 82, 90, 65, 88]

avg = calculate_average(marks)
highest = find_highest(marks)

print("Average Marks: " + avg)
print("Highest Marks: " + highest)

if avg >= 40
    print("Result: Pass")
else:
    print("Result: Fail")
`;
  const syntax = run(code);
  assert.equal(syntax.type, 'SyntaxError');
  assert.deepEqual(syntax.issues.map(({ line, type, status }) => [line, type, status]), [
    [4, 'IndexError', 'possible'],
    [15, 'LogicError', 'possible'],
    [29, 'SyntaxError', 'confirmed'],
  ]);
  assert.match(syntax.issues[0].suggestion.code, /range\(len\(numbers\)\)/);
  assert.match(syntax.issues[1].suggestion.code, /if num > highest:/);
  assert.equal(run(syntax.issues[0].suggestion.code).type, 'SyntaxError');
  assert.match(syntax.suggestion.code, /if avg >= 40:/);
  const index = run(syntax.suggestion.code);
  assert.equal(index.type, 'IndexError');
  assert.match(index.suggestion.code, /range\(len\(numbers\)\)/);
  assert.match(index.notices[0].message, /highest/i);
  const firstPrint = run(index.suggestion.code);
  assert.equal(firstPrint.type, 'TypeError');
  assert.match(firstPrint.suggestion.code, /str\(avg\)/);
  const secondPrint = run(firstPrint.suggestion.code);
  assert.equal(secondPrint.type, 'TypeError');
  assert.match(secondPrint.suggestion.code, /str\(highest\)/);
  const completed = run(secondPrint.suggestion.code);
  assert.equal(completed.kind, 'success');
  assert.match(completed.notices[0].message, /highest/i);
  const logicFix = completed.notices[0].suggestion.code;
  assert.match(logicFix, /if num > highest:/);
  const improved = run(logicFix);
  assert.match(improved.output, /Highest Marks: 90/);
  assert.match(improved.notices[0].message, /all-negative/);
});

test('does not propose code for unsupported cases or when a fix is ambiguous', () => {
  assert.equal(run('raise ValueError("bad")').suggestion, null);
  assert.equal(run('message = "hello"\nprint(message + "!")').notices.length, 0);
});

test('offers a variable spelling suggestion when one close match exists', () => {
  const result = run('total = 12\nprint(totl)');
  assert.equal(result.type, 'NameError');
  assert.match(result.suggestion.code, /print\(total\)/);
});

test('marks potential issues as unconfirmed and reports a runtime error only once', () => {
  const result = run('values = [1]\nfor i in range(len(values) + 1):\n    print(values[i])');
  assert.deepEqual(result.issues.map(({ line, type, status }) => [line, type, status]), [
    [3, 'IndexError', 'confirmed'],
  ]);
  const noIssue = run('values = [1]\nfor i in range(len(values)):\n    print(values[i])');
  assert.deepEqual(noIssue.issues, []);
});
