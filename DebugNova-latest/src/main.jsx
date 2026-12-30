import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Activity, ArrowDown, ArrowRight, Braces, Check, ChevronDown, CircleAlert, Clipboard, Code2, FlaskConical, Lightbulb, LockKeyhole, Moon, Play, RotateCcw, Sun, TerminalSquare } from 'lucide-react';
import { getAnalysis, getConceptGuide, getFixSuggestion } from './guides.js';
import { exercises, evaluations } from './exercises.js';
import { runPython } from './runtime.js';
import './styles.css';

const levels = [
  ['Locate the problem', 'Find where the mistake occurred'],
  ['Understand the mistake', 'Understand what went wrong'],
  ['Learn the concept', 'Understand the Python concept'],
  ['See how your code works', 'Explore what happens inside'],
  ['Think and try', 'Work toward your own solution'],
  ['Fix and verify', 'Review and test a possible correction'],
];

function diffLines(before, after) {
  const left = before.split('\n');
  const right = after.split('\n');
  const limit = 500;
  const leftLines = left.slice(0, limit);
  const rightLines = right.slice(0, limit);
  const width = rightLines.length + 1;
  const table = new Uint16Array((leftLines.length + 1) * width);
  for (let i = leftLines.length - 1; i >= 0; i -= 1) {
    for (let j = rightLines.length - 1; j >= 0; j -= 1) {
      const index = i * width + j;
      table[index] = leftLines[i] === rightLines[j]
        ? table[(i + 1) * width + j + 1] + 1
        : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    }
  }
  const rows = [];
  let i = 0;
  let j = 0;
  while (i < leftLines.length || j < rightLines.length) {
    if (i < leftLines.length && j < rightLines.length && leftLines[i] === rightLines[j]) {
      rows.push({ before: leftLines[i], after: rightLines[j], beforeType: 'same', afterType: 'same' });
      i += 1;
      j += 1;
    } else if (i < leftLines.length && (j >= rightLines.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) {
      rows.push({ before: leftLines[i], after: '', beforeType: 'removed', afterType: 'empty' });
      i += 1;
    } else {
      rows.push({ before: '', after: rightLines[j], beforeType: 'empty', afterType: 'added' });
      j += 1;
    }
  }
  return { rows, truncated: left.length > limit || right.length > limit };
}

function CodeComparison({ before, after }) {
  const diff = diffLines(before, after);
  return <div className="code-comparison">
    <div><span>ORIGINAL</span><pre>{diff.rows.map((row, index) => <code className={`diff-line diff-${row.beforeType}`} key={`before-${index}`}><span>{row.beforeType === 'empty' ? '' : String(index + 1).padStart(3, ' ')}</span>{row.before || ' '}</code>)}</pre></div>
    <div><span>PROPOSED</span><pre>{diff.rows.map((row, index) => <code className={`diff-line diff-${row.afterType}`} key={`after-${index}`}><span>{row.afterType === 'empty' ? '' : String(index + 1).padStart(3, ' ')}</span>{row.after || ' '}</code>)}</pre></div>
    {diff.truncated && <p className="diff-limit-note">Diff preview limited to the first 500 lines per version.</p>}
  </div>;
}

const editorTokens = /#[^\r\n]*|(?:'''[\s\S]*?'''|"""[\s\S]*?"""|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*")|\b(?:False|None|True)\b|\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)\b|\b\d+(?:\.\d+)?\b|\b(?:abs|all|any|bool|dict|enumerate|float|int|len|list|max|min|print|range|round|set|sorted|str|sum|tuple|zip)\b|[\[\](){}]/g;
const bracketPairs = { '(': ')', '[': ']', '{': '}' };
const closingBrackets = { ')': '(', ']': '[', '}': '{' };

function matchingBrackets(code, cursor) {
  const candidates = [cursor, cursor - 1].filter((position) => position >= 0 && position < code.length);
  for (const start of candidates) {
    const opening = code[start];
    if (bracketPairs[opening]) {
      let depth = 0;
      for (let index = start; index < code.length; index += 1) {
        if (code[index] === opening) depth += 1;
        if (code[index] === bracketPairs[opening] && --depth === 0) return [start, index];
      }
    } else if (closingBrackets[opening]) {
      let depth = 0;
      for (let index = start; index >= 0; index -= 1) {
        if (code[index] === opening) depth += 1;
        if (code[index] === closingBrackets[opening] && --depth === 0) return [index, start];
      }
    }
  }
  return [];
}

function highlightedCode(code, pair) {
  const nodes = [];
  let cursor = 0;
  let key = 0;
  for (const match of code.matchAll(editorTokens)) {
    const index = match.index;
    if (index > cursor) nodes.push(code.slice(cursor, index));
    const token = match[0];
    let kind = 'punctuation';
    if (token.startsWith('#')) kind = 'comment';
    else if (/^(?:'|"|'''|""")/.test(token)) kind = 'string';
    else if (/^\d/.test(token)) kind = 'number';
    else if (/^(?:False|None|True)$/.test(token)) kind = 'literal';
    else if (/^(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|finally|for|from|global|if|import|in|is|lambda|nonlocal|not|or|pass|raise|return|try|while|with|yield)$/.test(token)) kind = 'keyword';
    else if (/^(?:abs|all|any|bool|dict|enumerate|float|int|len|list|max|min|print|range|round|set|sorted|str|sum|tuple|zip)$/.test(token)) kind = 'builtin';
    nodes.push(<span className={`syntax-${kind}${pair.includes(index) ? ' bracket-match' : ''}`} key={key++}>{token}</span>);
    cursor = index + token.length;
  }
  if (cursor < code.length) nodes.push(code.slice(cursor));
  return nodes;
}

function CodeEditor({ code, onChange, onPaste, onAnalyze, line, issueStatus, editorRef, gutterRef }) {
  const [cursor, setCursor] = useState(0);
  const [scroll, setScroll] = useState({ top: 0, left: 0 });
  const pair = matchingBrackets(code, cursor);
  const lineCount = Math.max(code.split('\n').length, 10);

  function setCursorTo(start, end = start) {
    requestAnimationFrame(() => {
      if (!editorRef.current) return;
      editorRef.current.setSelectionRange(start, end);
      setCursor(start);
    });
  }

  function handleKeyDown(event) {
    const editor = event.currentTarget;
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      onAnalyze();
      return;
    }
    if (event.key === 'Tab') {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      if (!event.shiftKey && start === end) {
        onChange(`${code.slice(0, start)}    ${code.slice(end)}`);
        setCursorTo(start + 4);
      } else {
        const startLine = code.lastIndexOf('\n', start - 1) + 1;
        const endLineIndex = code.indexOf('\n', end);
        const endLine = endLineIndex < 0 ? code.length : endLineIndex;
        const block = code.slice(startLine, endLine);
        const updated = event.shiftKey
          ? block.replace(/^ {1,4}/gm, '')
          : block.replace(/^/gm, '    ');
        onChange(`${code.slice(0, startLine)}${updated}${code.slice(endLine)}`);
        setCursorTo(startLine, startLine + updated.length);
      }
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const lineStart = code.lastIndexOf('\n', start - 1) + 1;
      const beforeCursor = code.slice(lineStart, start);
      const indentation = beforeCursor.match(/^\s*/)?.[0] || '';
      const extraIndent = /:\s*(?:#.*)?$/.test(beforeCursor) ? '    ' : '';
      const next = `${code.slice(0, start)}\n${indentation}${extraIndent}${code.slice(end)}`;
      onChange(next);
      setCursorTo(start + 1 + indentation.length + extraIndent.length);
      return;
    }
    if (closingBrackets[event.key] && code[editor.selectionStart] === event.key) {
      event.preventDefault();
      setCursorTo(editor.selectionStart + 1);
      return;
    }
    if (bracketPairs[event.key] && editor.selectionStart === editor.selectionEnd) {
      event.preventDefault();
      const start = editor.selectionStart;
      onChange(`${code.slice(0, start)}${event.key}${bracketPairs[event.key]}${code.slice(start)}`);
      setCursorTo(start + 1);
    }
  }

  return <div className="editor-content">
    <div className="gutter" ref={gutterRef} aria-hidden="true">
      {Array.from({ length: lineCount }, (_, index) => <div className={line === index + 1 ? (issueStatus === 'confirmed' ? 'gutter-line confirmed-line' : 'gutter-line possible-line') : ''} key={index}>{String(index + 1).padStart(2, '0')}</div>)}
    </div>
    <div className="editor-textarea-shell">
      {line && <div className={issueStatus === 'confirmed' ? 'editor-error-line confirmed-error-line' : 'editor-error-line possible-error-line'} style={{ top: 19 + (line - 1) * 27 - scroll.top }} aria-hidden="true" />}
      <pre className="syntax-layer" style={{ transform: `translate(${-scroll.left}px, ${-scroll.top}px)` }} aria-hidden="true">{highlightedCode(code, pair)}{code.endsWith('\n') ? '' : '\n'}</pre>
      <textarea
        ref={editorRef}
        aria-label="main.py"
        spellCheck="false"
        value={code}
        onPaste={onPaste}
        onKeyDown={handleKeyDown}
        onClick={(event) => setCursor(event.currentTarget.selectionStart)}
        onKeyUp={(event) => setCursor(event.currentTarget.selectionStart)}
        onSelect={(event) => setCursor(event.currentTarget.selectionStart)}
        onScroll={(event) => {
          const nextScroll = { top: event.currentTarget.scrollTop, left: event.currentTarget.scrollLeft };
          setScroll(nextScroll);
          if (gutterRef.current) gutterRef.current.scrollTop = nextScroll.top;
        }}
        onChange={(event) => {
          onChange(event.target.value);
          setCursor(event.target.selectionStart);
        }}
      />
    </div>
  </div>;
}

function App() {
  const [page, setPage] = useState(location.pathname === '/evaluate' ? 'evaluate' : 'workbench');
  const [dark, setDark] = useState(false);
  const [learningMode, setLearningMode] = useState('beginner');
  const [presentationMode, setPresentationMode] = useState(false);
  const [exercise, setExercise] = useState('');
  const [detachedExercise, setDetachedExercise] = useState('');
  const [code, setCode] = useState(exercises[0].code);
  const [pastedError, setPastedError] = useState('');
  const [initial, setInitial] = useState(null);
  const [current, setCurrent] = useState(null);
  const [currentCode, setCurrentCode] = useState('');
  const [originalExercise, setOriginalExercise] = useState('');
  const [showSuggestion, setShowSuggestion] = useState(false);
  const [fixApplied, setFixApplied] = useState(false);
  const [resultsTab, setResultsTab] = useState('output');
  const [expandedLevels, setExpandedLevels] = useState([]);
  const [selectedIssueIndex, setSelectedIssueIndex] = useState(0);
  const [seen, setSeen] = useState([]);
  const [level, setLevel] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [runtimeStatus, setRuntimeStatus] = useState('idle');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [stats, setStats] = useState({ attempts: 0, changes: 0, clean: 0, hints: [] });
  const [evaluation, setEvaluation] = useState(null);
  const [evalProgress, setEvalProgress] = useState('');
  const runId = useRef(0);
  const activeRunRef = useRef(null);
  const gutterRef = useRef(null);
  const editorRef = useRef(null);

  useEffect(() => {
    const handlePop = () => setPage(location.pathname === '/evaluate' ? 'evaluate' : 'workbench');
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  function navigate(event, destination) {
    event.preventDefault();
    history.pushState(null, '', destination === 'evaluate' ? '/evaluate' : '/');
    setPage(destination);
    window.scrollTo(0, 0);
  }

  function reset() {
    runId.current += 1;
    activeRunRef.current?.cancel();
    activeRunRef.current = null;
    setBusy(false);
    setRuntimeStatus('idle');
    if (editorRef.current) editorRef.current.scrollTop = 0;
    if (gutterRef.current) gutterRef.current.scrollTop = 0;
    setInitial(null); setCurrent(null); setCurrentCode(''); setOriginalExercise('');
    setSeen([]); setLevel(-1); setExpandedLevels([]); setResultsTab('output'); setError(''); setCopied(false); setShowSuggestion(false); setFixApplied(false); setDetachedExercise(''); setSelectedIssueIndex(0); setBusy(false);
  }

  function chooseExercise(value) {
    reset();
    setExercise(value);
    if (value) {
      const selected = exercises.find((item) => item.id === value);
      setCode(selected.code); setPastedError('');
    }
  }

  function sample() {
    const selected = exercises.find((item) => item.id === exercise) || exercises[0];
    reset(); setExercise(selected.id); setCode(selected.code); setPastedError('');
  }

  function resetWorkspace() {
    const selected = exercises.find((item) => item.id === exercise) || exercises[0];
    reset();
    setCode(selected.code);
    setPastedError('');
  }

  function handlePaste(event) {
    const editor = event.currentTarget;
    if (exercise && editor.selectionStart === 0 && editor.selectionEnd === code.length
        && event.clipboardData.getData('text/plain')) {
      const previousExercise = exercise;
      reset();
      setExercise('');
      setDetachedExercise(previousExercise);
    }
  }

  function reattachExercise() {
    const previousExercise = detachedExercise;
    reset();
    setExercise(previousExercise);
  }

  function navigateToFinding(issue, index) {
    setSelectedIssueIndex(index);
    setLevel(0);
    setExpandedLevels([0]);
    setResultsTab('findings');
    setShowSuggestion(false);
    setCopied(false);
    if (!issue?.line) return;
    const lineHeight = window.matchMedia('(max-width: 700px)').matches ? 27 : 27;
    const targetTop = Math.max(0, (issue.line - 3) * lineHeight);
    if (editorRef.current) {
      editorRef.current.scrollTop = targetTop;
      if (gutterRef.current) gutterRef.current.scrollTop = targetTop;
      editorRef.current.focus({ preventScroll: true });
      document.querySelector('.editor-card')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  async function submit(isAttempt) {
    const submitted = code;
    if (!submitted.trim()) { setError('Add some Python code before analyzing.'); return; }
    if (isAttempt && !initial) { setError('Analyze your code before resubmitting an attempt.'); return; }
    setBusy(true); setError(''); setFixApplied(false);
    setRuntimeStatus('starting');
    const id = ++runId.current;
    try {
      const run = runPython(submitted, isAttempt ? originalExercise : exercise, 20000, setRuntimeStatus);
      activeRunRef.current = run;
      const result = await run;
      if (id !== runId.current) return;
      if (!isAttempt) {
        setInitial(result); setOriginalExercise(exercise);
        setSeen(result.ast ? [result.ast] : []);
      } else {
        if (result.executed && result.ast && !seen.includes(result.ast)) {
          setSeen([...seen, result.ast]);
          setStats((old) => ({ ...old, changes: old.changes + 1 }));
        }
      }
      setCurrent(result); setCurrentCode(submitted); setLevel(0); setExpandedLevels([0]); setResultsTab(result.issues.length ? 'findings' : 'output'); setCopied(false); setShowSuggestion(false); setSelectedIssueIndex(0);
      setStats((old) => ({ ...old, attempts: old.attempts + 1, clean: old.clean + (result.kind === 'success' ? 1 : 0) }));
    } catch (failure) {
      if (id === runId.current && failure.name !== 'AbortError') setError(failure.message);
    } finally {
      if (activeRunRef.current && id === runId.current) activeRunRef.current = null;
      if (id === runId.current) { setBusy(false); setRuntimeStatus('idle'); }
    }
  }

  function stopExecution() {
    if (!activeRunRef.current) return;
    runId.current += 1;
    activeRunRef.current.cancel();
    activeRunRef.current = null;
    setBusy(false);
    setRuntimeStatus('idle');
    setError('Execution stopped. The active Python worker was terminated.');
  }

  function openNext() {
    const next = Math.min(level + 1, levels.length - 1);
    setLevel(next);
    setExpandedLevels([next]);
    setStats((old) => ({ ...old, hints: [...old.hints, next] }));
  }

  async function evaluate() {
    setBusy(true); setError(''); setEvaluation(null);
    setRuntimeStatus('starting');
    const id = ++runId.current;
    const results = [];
    try {
      for (const [index, item] of evaluations.entries()) {
        setEvalProgress(`Running ${index + 1} of ${evaluations.length}: ${item.name}`);
        const run = runPython(item.code, item.exercise || '', 20000, setRuntimeStatus);
        activeRunRef.current = run;
        const result = await run;
        if (id !== runId.current) return;
        results.push({ ...item, actual: result, passed: result.kind === item.kind && result.type === item.type });
      }
      setEvaluation(results);
    } catch (failure) {
      if (id === runId.current && failure.name !== 'AbortError') setError(failure.message);
    } finally {
      if (activeRunRef.current && id === runId.current) activeRunRef.current = null;
      if (id === runId.current) { setBusy(false); setEvalProgress(''); setRuntimeStatus('idle'); }
    }
  }

  async function copy(text) {
    try { await navigator.clipboard.writeText(text); setCopied(true); }
    catch { setError('Could not copy to the clipboard. Select the code and copy it manually.'); }
  }

  const selectedIssue = current?.issues?.[selectedIssueIndex];
  const diagnosis = selectedIssue?.type === 'LogicError'
    ? { explanation: selectedIssue.message, hint: 'Compare the condition with the result you expect, then try representative inputs including edge cases.', fixExplanation: 'Review whether the comparison and initial value match the intended behavior.' }
    : selectedIssue?.type === 'TestFailure'
    ? { explanation: 'The program ran, but at least one exercise check produced an unexpected result.', hint: 'Follow the values through your function and compare the result with what the check expected.', fixExplanation: 'Review the function’s logic and compare its output with the expected result.' }
    : selectedIssue
    ? getAnalysis('', `${selectedIssue.type}: ${selectedIssue.message}`, [])
    : current?.kind === 'success'
    ? { explanation: 'This run completed without an exception. If an exercise is attached, its checks passed too.', hint: 'Try different inputs and check whether the results match what you expect.', fixExplanation: 'No correction was identified in this run.' }
    : getAnalysis('', pastedError, []);
  const fixedExample = selectedIssue?.status === 'confirmed'
    ? exercises.find((item) => item.id === originalExercise && item.code.trim() === currentCode.trim())
    : null;
  const suggestedFix = selectedIssue ? getFixSuggestion(selectedIssue, diagnosis, fixedExample?.fix) : null;
  const line = code === currentCode ? selectedIssue?.line : null;
  const canAdvance = level >= 0;
  const lockText = (index) => index === 0 ? 'Analyze your code to get started' : 'Open the previous hint when you are ready';
  const passed = evaluation?.filter((item) => item.passed).length || 0;
  const exerciseBrief = exercises.find((item) => item.id === exercise) || (code === exercises[0].code ? exercises[0] : null);
  const confirmedIssues = current?.issues?.map((issue, index) => ({ issue, index })).filter(({ issue }) => issue.status === 'confirmed') || [];
  const possibleIssues = current?.issues?.map((issue, index) => ({ issue, index })).filter(({ issue }) => issue.status === 'possible') || [];

  async function togglePresentation() {
    const next = !presentationMode;
    setPresentationMode(next);
    if (next && !document.fullscreenElement) {
      try { await document.documentElement.requestFullscreen(); } catch { /* Fullscreen is optional. */ }
    } else if (!next && document.fullscreenElement) {
      try { await document.exitFullscreen(); } catch { /* Fullscreen exit is optional. */ }
    }
  }

  const concept = getConceptGuide(selectedIssue?.type || 'RuntimeError', learningMode === 'beginner');

  const modeDetail = [
    line ? `Start at the highlighted line ${line} in main.py. Read the expression and the values immediately around it.` : 'Start with the error message and identify the code operation it describes.',
    learningMode === 'beginner'
      ? `${diagnosis.explanation} ${selectedIssue?.status === 'possible' ? 'This is a possible issue, so it has not been confirmed by execution.' : 'This finding was confirmed when Python ran the program.'}`
      : diagnosis.explanation,
    learningMode === 'beginner' ? concept.explanation : `${concept.term} · ${concept.explanation}`,
    current?.trace?.length
      ? 'The Execution trace tab shows captured source lines and variable values from this run.'
      : 'No runtime trace is available for this run. Syntax failures and blocked code stop before execution.',
    learningMode === 'beginner'
      ? `${diagnosis.hint}\n\nGuiding question: ${concept.question || 'What small change could you test first?'}`
      : `${diagnosis.hint}\n\nTest one small change, then rerun the program.`,
    `${diagnosis.fixExplanation}${suggestedFix?.explanation ? `\n\nPossible approach: ${suggestedFix.explanation}` : ''}`,
  ];

  return <div className={`${dark ? 'app dark' : 'app'}${presentationMode ? ' presentation' : ''}`}>
    <aside className="sidebar">
      <a className="brand" href="/" onClick={(event) => navigate(event, 'workbench')}><span className="brand-symbol"><Braces size={23} strokeWidth={2.2} /></span><span><strong>DebugNova<span className="brand-dot">.</span></strong><small>PYTHON DEBUGGING LAB</small></span></a>
      <div className="side-label">YOUR WORKSPACE <span>01</span></div>
      <nav className="side-nav" aria-label="Primary">
        <a className={page === 'workbench' ? 'active' : ''} href="/" onClick={(event) => navigate(event, 'workbench')}><TerminalSquare size={17} /> <span>Debug workspace</span><ArrowRight size={14} /></a>
        <a className={page === 'evaluate' ? 'active' : ''} href="/evaluate" onClick={(event) => navigate(event, 'evaluate')}><Activity size={17} /> <span>Accuracy check</span><ArrowRight size={14} /></a>
      </nav>
      <div className="side-bottom"><div className="side-marker"><span /> BROWSER RUNTIME</div><p>Built for the curious.<br />One clue at a time.</p><div className="side-version">DEBUGNOVA / WORKSPACE 01</div></div>
    </aside>
    <div className="workspace">
      <header className="workspace-bar"><div className="breadcrumbs"><span>WORKSPACE</span><span>/</span><strong>{page === 'workbench' ? 'DEBUGGER' : 'ACCURACY CHECK'}</strong></div><div className="bar-actions"><span className={`runtime-badge runtime-${runtimeStatus}`}><span /> {runtimeStatus === 'loading' ? 'LOADING PYTHON' : runtimeStatus === 'running' ? 'PYTHON RUNNING' : runtimeStatus === 'starting' ? 'STARTING PYTHON' : 'PYTHON IN BROWSER'}</span><label className="mode-selector"><span className="sr-only">Learning mode</span><select value={learningMode} onChange={(event) => setLearningMode(event.target.value)}><option value="beginner">Beginner</option><option value="standard">Standard</option></select></label><button className="icon-button presentation-button" onClick={togglePresentation} aria-label={presentationMode ? 'Exit presentation mode' : 'Enter presentation mode'}>{presentationMode ? 'Exit' : 'Present'}</button><button className="icon-button" onClick={() => setDark(!dark)} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>{dark ? <Sun size={17} /> : <Moon size={17} />}</button></div></header>
      {page === 'workbench' ? <main className="main">
        <section className="intro">
          <div><div className="eyebrow"><span className="eyebrow-dot" /> THE PYTHON DEBUGGING WORKSPACE</div><h1>Find the bug. <span>Understand the why.</span></h1><p>Debug Python step by step, with real output and guided hints.</p><a className="intro-link" href="#editor">START INVESTIGATING <ArrowDown size={14} /></a></div>
          <div className="intro-art" aria-hidden="true"><div className="art-cross">+</div><div className="art-frame"><span className="art-corner top-left"></span><span className="art-corner bottom-right"></span><div className="art-symbol"><span>{'{'}</span><Activity size={42} strokeWidth={1.2} /><span>{'}'}</span></div><div className="art-label">A LITTLE CURIOSITY<br />GOES A LONG WAY <span>↗</span></div></div><div className="art-index">FIG. 01 / THE PROCESS</div></div>
        </section>
        <div className="safety-notice"><CircleAlert size={16} /><span><strong>Prototype, not a secure sandbox.</strong> Run only code you trust. Code can access browser resources or the network; import and call restrictions can be bypassed.</span></div>
        <div className="section-heading" id="editor"><div><span className="section-number">01 / THE INPUT</span><h2>Start with your code<span>.</span></h2><p>Paste a program, or load a sample to explore.</p></div><span className="section-aside">PYTHON / LOCAL WORKSPACE</span></div>
        <div className="debug-grid">
          <div className="debug-main">
            <section className="editor-card" aria-label="Python code editor">
              <div className="editor-toolbar"><div className="file-tab"><span className="file-glyph">py</span><span>main.py</span><span className="tab-dot" /></div><div className="editor-options"><div className="select-wrapper"><label htmlFor="exercise" className="sr-only">Attach an exercise</label><select id="exercise" value={exercise} onChange={(event) => chooseExercise(event.target.value)}><option value="">No exercise attached</option>{exercises.map((item) => <option value={item.id} key={item.id}>{item.name}</option>)}</select><ChevronDown size={14} /></div><button className="toolbar-button" onClick={sample} aria-label="Load sample"><RotateCcw size={14} /> <span>Load sample</span></button></div></div>
              {detachedExercise && <div className="exercise-brief" role="status"><span>Exercise checks detached for your pasted program.</span><button className="toolbar-button" onClick={reattachExercise}>Reattach exercise checks</button></div>}
              {exerciseBrief?.description && <div className="exercise-brief"><strong>{exerciseBrief.name}</strong><span>{exerciseBrief.description} {exercise ? 'Exercise checks attached.' : 'Select Load sample to attach exercise checks.'}</span></div>}
              <CodeEditor code={code} onChange={(value) => { setCode(value); setFixApplied(false); }} onPaste={handlePaste} onAnalyze={() => submit(Boolean(initial))} line={line} issueStatus={selectedIssue?.status} editorRef={editorRef} gutterRef={gutterRef} />
              <div className="editor-footer"><div><span className="online-dot" /> PYTHON 3 <span className="footer-divider">/</span> {code.split('\n').length} LINES</div><span>YOUR CODE, YOUR PACE</span></div>
            </section>
            <details className="traceback-input"><summary><span><Code2 size={16} /> Add an error message <small>OPTIONAL</small></span><ChevronDown size={16} /></summary><label htmlFor="pasted-error">Paste the error message you saw</label><textarea id="pasted-error" placeholder="NameError: name 'totl' is not defined" value={pastedError} onChange={(event) => setPastedError(event.target.value)} /></details>
            <div className="action-row"><div><button className="primary" disabled={busy} onClick={() => submit(Boolean(initial))}>{busy ? <Activity size={17} /> : <Play size={16} fill="currentColor" />} {busy ? runtimeStatus === 'loading' ? 'Loading Python…' : 'Analyzing…' : initial ? 'Check my changes' : 'Analyze Code'} <ArrowRight size={16} /></button>{busy && <button className="secondary stop-button" onClick={stopExecution}><CircleAlert size={15} /> Stop execution</button>}<button className="secondary" disabled={busy} onClick={resetWorkspace}><RotateCcw size={15} /> Reset</button>{initial && <button className="secondary" disabled={busy} onClick={() => submit(false)}><RotateCcw size={15} /> Start fresh</button>}</div><span><span className="online-dot" /> RUNS IN YOUR BROWSER <kbd>Ctrl/⌘ + Enter</kbd></span></div>
            {fixApplied && <div className="no-findings" role="status"><Check size={18} /><span>Fix applied to the editor. Review it, then select Check my changes.</span></div>}
            {error && <div className="error-message" role="alert"><CircleAlert size={16} /> {error}</div>}
            <div className="section-heading report-heading" id="report"><div><span className="section-number">02 / THE INVESTIGATION</span><h2>Read the signals<span>.</span></h2><p>Work through findings in the order they appear in your code.</p></div><span className="section-aside">{current ? `${current.issues.length} FINDING${current.issues.length === 1 ? '' : 'S'} / LAST RUN` : 'AWAITING ANALYSIS'}</span></div>
            {!current ? <div className="empty-report"><div className="empty-icon"><span /><Activity size={25} /></div><div><span className="empty-kicker">NO TRACE YET</span><h3>Results will appear here.</h3><p>Run an analysis to see program output, confirmed errors, possible issues and supported runtime trace data.</p></div><span className="empty-mark" aria-hidden="true">{'{ }'}</span></div> : <div className="report-panel results-panel">
              <div className="report-panel-heading"><div><span className="mini-label">LAST RUN · {current.kind.toUpperCase()}</span><h3>Analysis results <span>{String(current.issues.length).padStart(2, '0')}</span></h3></div>{code !== currentCode && <span className="order-note">STALE · REANALYZE</span>}</div>
              <div className="results-tabs" role="tablist" aria-label="Analysis result panels">
                <button role="tab" aria-selected={resultsTab === 'output'} className={resultsTab === 'output' ? 'active' : ''} onClick={() => setResultsTab('output')}>Output &amp; tests</button>
                <button role="tab" aria-selected={resultsTab === 'findings'} className={resultsTab === 'findings' ? 'active' : ''} onClick={() => setResultsTab('findings')}>Error findings <span>{current.issues.length}</span></button>
                <button role="tab" aria-selected={resultsTab === 'trace'} className={resultsTab === 'trace' ? 'active' : ''} onClick={() => setResultsTab('trace')}>Execution trace <span>{current.trace?.length || 0}</span></button>
              </div>
              {code !== currentCode && <div className="stale-note">The editor has changed since this run. Reanalyze to refresh output, tests and findings.</div>}
              {resultsTab === 'output' && <div className="results-content">
                <div className="run-output">
                  <div className="output-label"><span>PROGRAM OUTPUT</span><span>{current.kind === 'success' ? 'COMPLETED' : current.type.toUpperCase()}</span></div>
                  <div className={current.kind === 'success' ? 'result-status success' : 'result-status'}>{current.kind === 'success' ? current.tests?.length ? 'Program completed; exercise checks are listed below.' : 'Program ran without a Python error.' : `${current.kind === 'logic' ? 'Exercise check failed' : current.kind === 'syntax' ? 'Syntax error' : 'Runtime error'} · ${current.type}${current.line ? ` · line ${current.line}` : ''}`}</div>
                  {current.output ? <pre>{current.output}</pre> : <p>No standard output was produced.</p>}
                  {current.message && <pre className="runtime-message">{current.message}</pre>}
                  {current.kind === 'success' && !current.tests?.length && <p>{originalExercise ? 'No exercise checks were run for this program.' : 'No exercise is attached, so output correctness has not been checked.'}</p>}
                  {pastedError && current.kind === 'success' && <p>The pasted error was not reproduced in this run.</p>}
                </div>
                {current.tests?.length > 0 && <section className="exercise-tests"><div className="output-label"><span>EXERCISE CHECKS</span><span>{current.tests.filter((item) => item.passed).length}/{current.tests.length} PASSED</span></div>{current.tests.map((item, index) => <div className="test-result" key={`${item.input}-${index}`}><span className={item.passed ? 'pass' : 'fail'}>{item.passed ? 'PASS' : 'FAIL'}</span><div><strong>Input</strong><code>{item.input}</code></div><div><strong>Expected</strong><code>{item.expected}</code></div><div><strong>Actual</strong><code>{item.actual}</code></div></div>)}</section>}
              </div>}
              {resultsTab === 'findings' && <div className="results-content">
                {confirmedIssues.length > 0 && <section className="finding-group"><h4>Confirmed errors <span>{confirmedIssues.length}</span></h4><ol className="issues-list">{confirmedIssues.map(({ issue, index }) => <li key={`confirmed-${issue.line}-${issue.type}-${index}`}><FindingButton issue={issue} index={index} selected={index === selectedIssueIndex} onSelect={navigateToFinding} /></li>)}</ol></section>}
                {possibleIssues.length > 0 && <section className="finding-group"><h4>Possible issues <span>{possibleIssues.length}</span></h4><p className="report-intro">These are static-analysis clues, not errors confirmed by this run.</p><ol className="issues-list">{possibleIssues.map(({ issue, index }) => <li key={`possible-${issue.line}-${issue.type}-${index}`}><FindingButton issue={issue} index={index} selected={index === selectedIssueIndex} onSelect={navigateToFinding} /></li>)}</ol></section>}
                {!current.issues.length && <div className="no-findings"><Check size={18} /><span>No error findings were reported in this run.</span></div>}
                {current.kind === 'syntax' && <p className="report-intro">Python could not execute this program. Findings from valid code before the syntax error may be incomplete.</p>}
              </div>}
              {resultsTab === 'trace' && <ExecutionTrace trace={current.trace || []} truncated={Boolean(current.traceTruncated)} />}
            </div>}
          </div>
          <aside className="guide-panel" aria-live="polite">
            <div className="guide-panel-top"><span className="mini-label">YOUR FIELD GUIDE</span><Lightbulb size={19} /></div><h3>Follow the thread<span>.</span></h3><p className="guide-description">{selectedIssue ? `Exploring ${selectedIssue.status === 'possible' ? 'possible ' : ''}${selectedIssue.type === 'LogicError' ? 'logic error' : selectedIssue.type}${line ? ` on line ${line}` : ''}.` : current ? 'The run finished without an exception. Explore the guide for next steps.' : 'Analyze your code to unlock the six-level hint guide.'}</p>
            <div className="hint-progress" aria-label={`${Math.max(level + 1, 0)} of 6 stages unlocked`}><div className="hint-progress-label"><span>{Math.max(level + 1, 0)}/6 stages</span><span>{Math.max(level, 0)} completed</span></div><div className="hint-progress-track"><span style={{ width: `${Math.max(level + 1, 0) / 6 * 100}%` }} /></div></div>
            <ol className="guide-list">{levels.map(([title, subtitle], index) => {
              const unlocked = index <= level;
              const expanded = expandedLevels.includes(index);
              const status = index < level ? 'completed' : index === level ? 'active' : 'locked';
              return <li key={title} className={`guide-step ${status}`}>
                <button className="guide-step-toggle" disabled={!unlocked} aria-expanded={unlocked && expanded} onClick={() => setExpandedLevels((previous) => previous.includes(index) ? previous.filter((item) => item !== index) : [...previous, index])}>
                  <span className="step-marker">{index < level ? <Check size={13} /> : index === level ? String(index + 1).padStart(2, '0') : <LockKeyhole size={12} />}</span>
                  <span className="step-heading"><strong>{title}</strong><small>{subtitle}</small></span>
                  {unlocked && <ChevronDown className={expanded ? 'step-chevron expanded' : 'step-chevron'} size={15} />}
                </button>
                {unlocked && expanded && <div className="guide-step-content">{index === 0 && line && <div className="line-reference">main.py · line {line}</div>}<p>{modeDetail[index]}</p>{index === level && level < 5 && <button className="open-hint" onClick={openNext}>REVEAL NEXT STAGE <ArrowRight size={13} /></button>}</div>}
                {!unlocked && <span className="step-locked">{lockText(index)}</span>}
              </li>;
            })}</ol>
            {selectedIssue && <div className="suggestion-area"><div className="guide-divider" /><span className="mini-label">READY FOR A NUDGE?</span><p>{level >= 5 ? 'Review and edit a proposed change before accepting it.' : 'Reveal level 6 before reviewing a correction.'}</p>{level >= 5 && <button className="suggest-button" onClick={() => setShowSuggestion(!showSuggestion)}><Lightbulb size={16} /> {showSuggestion ? 'Hide suggestion' : 'Suggest a fix'} <ArrowRight size={15} /></button>}{showSuggestion && level >= 5 && <SuggestionCard suggestion={suggestedFix} stale={code !== currentCode} copied={copied} onCopy={copy} before={currentCode} onReject={() => setShowSuggestion(false)} onApply={(value) => { setCode(value); setFixApplied(true); setShowSuggestion(false); }} />}</div>}
          </aside>
        </div>
        <section className="practice-section"><div className="practice-heading"><div><span className="section-number">03 / KEEP EXPLORING</span><h2>Try a practice trace<span>.</span></h2><p>Choose an exercise to load code with expected-output checks.</p></div><span className="section-aside">{exercises.length} STARTING POINTS</span></div><div className="practice-grid">{exercises.map((item, index) => <button key={item.id} onClick={() => { chooseExercise(item.id); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><span className="practice-number">0{index + 1} <span>↗</span></span><strong>{item.name}</strong><small>{item.category}</small><ArrowRight size={17} /></button>)}</div></section>
        <footer className="workspace-footer"><span>DEBUGNOVA <span>©</span> PYTHON DEBUGGING LAB</span><span>{stats.attempts} RUNS &nbsp; / &nbsp; {stats.changes} CODE CHANGES &nbsp; / &nbsp; {stats.hints.length} CLUES &nbsp; / &nbsp; {stats.attempts ? `${Math.round(stats.clean / stats.attempts * 100)}%` : '—'} CLEAN RUNS</span></footer>
      </main> : <main className="main evaluation-page">
        <section className="eval-intro"><div><div className="eyebrow"><span className="eyebrow-dot" /> AN INSIDE LOOK</div><h1>Put the analyzer<br /><span>to the test.</span></h1><p>See how the same analyzer used in the workspace handles nine known Python programs.</p></div><button className="primary" disabled={busy} onClick={evaluate}><Play size={16} fill="currentColor" /> {busy ? 'Running evaluation…' : 'Run accuracy check'} <ArrowRight size={16} /></button></section>
        <div className="safety-notice"><CircleAlert size={16} /><span><strong>Prototype, not a secure sandbox.</strong> These examples run in your browser. The workspace should only be used with code you trust.</span></div>
        {error && <div className="error-message" role="alert">{error}</div>}
        <div className="section-heading"><div><span className="section-number">01 / THE BENCHMARK</span><h2>Results, in detail<span>.</span></h2><p>Three syntax, three runtime, and three logic cases.</p></div><span className="section-aside">9 KNOWN PROGRAMS</span></div>
        <div className="evaluation-summary"><div><span className="mini-label">DIAGNOSIS ACCURACY</span><strong>{evaluation ? `${Math.round(passed / evaluation.length * 100)}%` : '—'}</strong><small>{evaluation ? `${passed} of ${evaluation.length} diagnoses matched` : 'Run the check to see results'}</small></div><div className="summary-breakdown">{['syntax', 'runtime', 'logic'].map((kind) => <div key={kind}><span>{kind}</span><strong>{evaluation ? `${evaluation.filter((item) => item.kind === kind && item.passed).length} / 3` : '—'}</strong></div>)}</div><Activity className="summary-art" size={80} strokeWidth={0.8} /></div>
        <div className="evaluation-list"><div className="evaluation-list-header"><span>TEST CASE</span><span>OUTCOME</span></div>{evalProgress && <p className="evaluation-message">{evalProgress}</p>}{evaluation ? evaluation.map((item, index) => <div className="evaluation-row" key={item.name}><span className="case-number">{String(index + 1).padStart(2, '0')}</span><div><strong>{item.name}</strong><small>EXPECTED {item.kind} / {item.type} &nbsp;·&nbsp; GOT {item.actual.kind} / {item.actual.type || 'none'}</small></div><span className={item.passed ? 'pass' : 'fail'}>{item.passed ? 'PASS' : 'FAIL'}</span></div>) : !evalProgress && <p className="evaluation-message">Your evaluation results will appear here after you run the check.</p>}</div>
        <div className="evaluation-note"><CircleAlert size={16} /><p>A diagnosis counts as correct when both its error kind and type match. Line numbers are informational. Results last for this page session.</p></div>
        <footer className="workspace-footer"><span>DEBUGNOVA / PYTHON DEBUGGING LAB</span><span>TEST. LEARN. ITERATE.</span></footer>
      </main>}
    </div>
  </div>;
}

function FindingButton({ issue, index, selected, onSelect }) {
  return <button className={selected ? 'issue-item selected' : 'issue-item'} aria-pressed={selected} onClick={() => onSelect(issue, index)}>
    <span className="issue-line">{issue.line ? `LINE ${String(issue.line).padStart(2, '0')}` : 'LINE —'}</span>
    <span className="issue-info">
      <span className="issue-name"><strong>{issue.type === 'LogicError' ? 'Logic error' : issue.type}</strong><span className={`issue-badge ${issue.status}`}>{issue.status}</span></span>
      <small>{issue.message}</small>
    </span>
    <ArrowRight className="issue-arrow" size={15} />
  </button>;
}

function ExecutionTrace({ trace, truncated }) {
  const [index, setIndex] = useState(0);
  useEffect(() => setIndex(0), [trace]);
  if (!trace.length) return <div className="trace-empty"><Activity size={19} /><div><strong>No execution trace captured</strong><p>Only executed user-code lines appear here. Syntax errors and blocked operations stop before Python code runs.</p></div></div>;
  const stepIndex = Math.min(index, trace.length - 1);
  const step = trace[stepIndex];
  return <div className="execution-trace">
    <div className="trace-toolbar"><div><span className="mini-label">CAPTURED RUNTIME DATA</span><strong>Step {stepIndex + 1} of {trace.length}</strong></div><div><button className="secondary" disabled={stepIndex === 0} onClick={() => setIndex(stepIndex - 1)}>Previous</button><button className="secondary" disabled={stepIndex >= trace.length - 1} onClick={() => setIndex(stepIndex + 1)}>Next</button></div></div>
    <div className="trace-source"><span>LINE {step.line}</span><code>{step.source || '(source unavailable)'}</code></div>
    {step.loopVariables?.length > 0 && <div className="trace-loop"><strong>Loop values at this step</strong>{step.loopVariables.map(([name, value]) => <code key={name}>{name} = {value}</code>)}</div>}
    <div className="trace-variables"><strong>Variables at this step</strong>{step.variables?.length > 0 ? <dl>{step.variables.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl> : <p>No local variables were available at this line.</p>}</div>
    {truncated && <p className="trace-note">Trace capture stopped at 200 steps; execution continued normally.</p>}
    <p className="trace-note">Values are snapshots captured from the Python worker; repeated loop-variable values reflect actual execution.</p>
  </div>;
}

function SuggestionCard({ suggestion, stale, copied, onCopy, onReject, onApply, before }) {
  const [draft, setDraft] = useState(suggestion?.code || '');
  useEffect(() => setDraft(suggestion?.code || ''), [suggestion?.code]);
  return <div className="suggestion-card">
    <strong>{suggestion.title}</strong><p>{suggestion.explanation}</p>
    {suggestion.code ? <>
      <p>Review the changed lines, edit the draft if needed, then accept it to replace the editor contents.</p>
      <CodeComparison before={before} after={draft} />
      <label className="draft-label" htmlFor="suggested-code">EDIT PROPOSED CORRECTION</label>
      <textarea id="suggested-code" className="suggested-code-editor" value={draft} onChange={(event) => setDraft(event.target.value)} spellCheck="false" />
      <div className="suggestion-actions">
        <button className="text-button" onClick={() => onCopy(draft)}><Clipboard size={14} /> {copied ? 'Copied' : 'Copy draft'}</button>
        <button className="secondary" onClick={onReject}>Reject</button>
        <button className="primary" disabled={stale || !draft.trim()} onClick={() => onApply(draft)}>Accept correction</button>
      </div>
      {stale && <p>Your editor has changed since this run. Reanalyze before accepting this correction.</p>}
    </> : <>
      {suggestion.example && <div className="fix-code"><div><span>ILLUSTRATIVE EXAMPLE — ADAPT TO YOUR CODE</span></div><pre>{suggestion.example}</pre></div>}
      <p>No automatic code change is available for this finding. Adapt the guidance to your program and run it again.</p>
      <button className="secondary" onClick={onReject}>Close</button>
      {stale && <p>Your editor has changed since this run. Check your changes for up-to-date guidance.</p>}
    </>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App />);
