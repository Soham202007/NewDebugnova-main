# DebugNova

Created by **Soham chand**

A React Python debugging education platform with browser-side execution, exercise checks, a six-level learning ladder, Beginner and Standard modes, presentation mode, and a nine-program evaluation.

## Contributors

- **Soham chand** ([@Soham202007](https://github.com/Soham202007))

## Run locally

```sh
npm install
npm run dev
```

Open the URL printed by Vite. Run `npm run build` for a production build and `npm test` for the guidance tests. The Python runtime is copied from the installed Pyodide package to `public/pyodide` when starting or building the app.

Choose an exercise or edit the starter program in the IDE-style workspace. The editor highlights common Python tokens, inserts indentation and matching brackets, and can be resized. Select **Analyze Code** or press **Ctrl/Cmd+Enter**. While Python is running, **Stop execution** terminates its worker. **Reset** restores the selected sample (or the default starter program).

Attach an exercise to check the program's logic. The **Output & tests** panel shows actual program output and each exercise check's expected and actual return value; pass states come only from checks that ran and passed. Explore the collapsible six-stage field guide, then edit the code and select **Check my changes** to analyze again. Meaningful edits are counted separately from whitespace and comments.

When you replace the entire editor contents by pasting a program, attached exercise checks are detached so they do not test unrelated code. Use **Reattach exercise checks** to test a pasted solution against the previously selected exercise without replacing your code. Pasting into part of a program keeps the exercise attached.

The default class-report sample has multiple bugs and asks for averages rounded to two decimal places, with `None` for empty score lists. Select **Load sample** to attach its exercise checks, or choose another exercise from the selector.

The issues list shows the error type and source line, sorted from top to bottom. It selects the earliest finding for guidance; select another finding to explore it. Potential issues are labeled **possible**, and the exception or exercise failure observed during the run is labeled **confirmed**. When syntax is invalid, the analyzer may inspect a valid prefix, but it cannot discover every issue before Python can run the program.

Select **Suggest a fix** to review a possible correction or next step for the selected finding. When a specific code change is available, select **Apply fix to editor**, review it, and select **Check my changes**. The local analyzer can suggest changes for certain missing colons, off-by-one loops, string concatenation errors, misspelled variable names, and dictionary or sequence lookups; these rules also work with pasted programs. Unchanged built-in examples also have example fixes. For some zero-division and lookup cases, a suggested guard uses `None` for missing values; review whether that behavior is appropriate. Other errors receive type-specific or general guidance, sometimes with an example to adapt; illustrative examples cannot be applied automatically. Suggestions are not guaranteed and may reveal another error on the next run. Some likely logic issues are flagged as questions, but arbitrary logic errors and every possible Python error cannot be reliably detected or fixed. Validate the program's behavior with representative inputs, including edge cases.

The field guide uses six stages: Locate the problem, Understand the mistake, Learn the concept, See how your code works, Think and try, and Fix and verify. Beginner mode adds simple definitions and step-by-step questions. Standard mode provides shorter, more direct technical guidance. Both modes preserve code, findings, revealed hints, and session statistics. Presentation mode increases key text and control sizes and can enter fullscreen; it can be used with either theme.

The **Execution trace** tab contains bounded snapshots from actual Python line events: source line, local variables, and active loop variables. It captures at most 200 snapshots per run and marks when that limit is reached; syntax errors and blocked operations have no trace because user code did not execute. Values are safely summarized, so custom objects are shown by type rather than calling their representation methods.

Suggested corrections are review-only until accepted. The side-by-side diff marks removed and added lines; edit the proposed draft, accept it to place it in the editor, or reject it. Re-run the program to validate any accepted change.

Python runs locally in a disposable Web Worker with a 20-second timeout. Stop execution terminates the active worker. The runtime status indicates initialization and execution; a network or runtime load failure is reported in the workspace. The prototype blocks some direct imports and calls, but **is not a secure sandbox**: the restrictions can be bypassed and code may access browser resources or the network. Only run code you trust. No code is intentionally sent to a server. The first run may take longer while Python loads.

The evaluation page runs nine fixed examples through the same analyzer. Statistics and evaluation results last only for the current page session.
