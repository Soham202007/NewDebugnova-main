import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getAnalysis, getFixSuggestion, guides, hintLevels, getConceptGuide } from './guides.js';

test('provides all six educational hint levels', () => {
  assert.equal(hintLevels.length, 6);
  assert.deepEqual(hintLevels.map((level) => level[0]), [
    'Locate the problem',
    'Understand the mistake',
    'Learn the concept',
    'See how your code works',
    'Think and try',
    'Fix and verify',
  ]);
});

test('provides beginner concepts and an unknown-error fallback', () => {
  assert.match(getConceptGuide('IndexError', true).explanation, /positions start at 0/i);
  assert.match(getConceptGuide('NameError', true).explanation, /misspelled or not defined/i);
  assert.doesNotMatch(getConceptGuide('NameError', true).explanation, /index|list/i);
  assert.equal(getConceptGuide('MysteryError', true).term, 'MysteryError');
  assert.match(getConceptGuide('MysteryError', true).explanation, /traceback/i);
  assert.match(getConceptGuide('IndexError', false).explanation, /sequence/i);
});

test('recognizes common exception lines and uses specific guidance', () => {
  for (const type of ['KeyError', 'ValueError', 'FileNotFoundError', 'ModuleNotFoundError', 'ZeroDivisionError']) {
    const result = getAnalysis('', `Traceback (most recent call last):\n  File "main.py", line 1\n${type}: details`, []);
    assert.equal(result.label, type);
    assert.equal(result.explanation, guides[type].explanation);
  }
});

test('uses the last exception in a chained traceback, not names in source or messages', () => {
  const error = 'Traceback (most recent call last):\n    raise ValueError("oops")\nValueError: bad value\n\nDuring handling of the above exception, another exception occurred:\n\nTraceback (most recent call last):\nKeyError: NameError';
  assert.equal(getAnalysis('', error, []).label, 'KeyError');
});

test('preserves unknown exception names and uses generic guidance instead of an earlier error', () => {
  const result = getAnalysis('', 'ValueError: original\ncustom.MyError: final', []);
  assert.equal(result.label, 'MyError');
  assert.match(result.fixExplanation, /error message/i);
});

test('keeps exact example fixes only when both inputs match', () => {
  const examples = [{ code: 'broken()', error: 'KeyError: x', label: 'example', fix: 'fixed()' }];
  assert.equal(getAnalysis('broken()', 'KeyError: x', examples).fix, 'fixed()');
  assert.equal(getAnalysis('different()', 'KeyError: x', examples).fix, undefined);
});

test('falls back when there is no exception line', () => {
  assert.equal(getAnalysis('', 'no traceback provided', []).label, 'Your traceback');
});

test('offers actionable guidance for known and unknown errors without inventing code fixes', () => {
  const key = { type: 'KeyError', message: "'name'" };
  const keySuggestion = getFixSuggestion(key, getAnalysis('', "KeyError: 'name'", []));
  assert.match(keySuggestion.explanation, /key/i);
  assert.match(keySuggestion.example, /in /);
  assert.equal(keySuggestion.code, undefined);

  const custom = { type: 'MyError', message: 'invalid state' };
  const fallback = getFixSuggestion(custom, getAnalysis('', 'MyError: invalid state', []));
  assert.match(fallback.explanation, /message|line/i);
  assert.equal(fallback.code, undefined);
});

test('preserves specific and built-in code suggestions ahead of general guidance', () => {
  const diagnosis = getAnalysis('', 'NameError: missing', []);
  const specific = { title: 'Specific', explanation: 'Check the name.', code: 'print(name)' };
  assert.equal(getFixSuggestion({ type: 'NameError', suggestion: specific }, diagnosis, 'print(other)'), specific);
  const example = getFixSuggestion({ type: 'NameError' }, diagnosis, 'print(other)');
  assert.equal(example.code, 'print(other)');
});
