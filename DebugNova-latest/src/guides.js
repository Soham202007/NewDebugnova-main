// Guidance is based on https://docs.python.org/3/library/exceptions.html.
export const guides = {
  NameError: {
    explanation: "Python couldn't find a name used in your code. It may be misspelled, or it may not have been defined yet.",
    question: 'Find the name mentioned in the error. Where is it defined in your code?',
    hint: 'Check the spelling and capitalization of the name, and make sure it is defined before you use it.',
    fixExplanation: 'Match the name to an existing variable, or define it before this line. The right change depends on what your program should do.',
  },
  UnboundLocalError: {
    explanation: 'A function tried to use a local variable before it had been assigned a value.',
    question: 'Where is this variable assigned in the function? Is there a path that uses it first?',
    hint: 'An assignment anywhere in a function usually makes that name local to the function.',
    fixExplanation: 'Ensure the local variable is assigned before use, or pass the value into the function if it comes from outside.',
  },
  TypeError: {
    explanation: 'An operation received a type of value it cannot work with, such as trying to add a number to text.',
    question: 'Which values are involved in the operation? What type is each one?',
    hint: 'Look at the types named in the error. You may need to convert a value or use a different operation.',
    fixExplanation: 'Use compatible types for the operation. For example, str(value) converts a value to text when you intend to join strings.',
  },
  ValueError: {
    explanation: 'A function received a value of the right kind, but the value itself was not suitable.',
    question: 'Which value is being passed to the function, and what values does the function expect?',
    hint: 'For example, int("hello") cannot turn that text into a whole number.',
    fixExplanation: 'Check or clean the input before using it, and handle invalid values when they are possible.',
  },
  IndexError: {
    explanation: "Your code is trying to access a position that doesn't exist in a sequence.",
    question: 'How many items are in the list, and which position are you trying to access?',
    hint: 'Python list indexes start at 0. For a list of three items, the last index is 2.',
    fixExplanation: 'Use an index that exists, or check the length of the sequence before accessing it.',
  },
  KeyError: {
    explanation: 'A dictionary or another mapping does not contain the key your code requested.',
    question: 'What key are you looking for, and which keys are actually present?',
    hint: 'Keys are case-sensitive. You can check whether a key exists with the in operator.',
    fixExplanation: 'Use an existing key, add the missing key when appropriate, or handle its absence with get() or a condition.',
  },
  AttributeError: {
    explanation: 'An object does not have the attribute or method your code tried to use.',
    question: 'What is the value and type of the object before the dot? Does that type have the requested attribute?',
    hint: 'Check spelling and capitalization, and check whether the object is unexpectedly None.',
    fixExplanation: 'Use an attribute supported by that object, or find out why the object has a different type or value than expected.',
  },
  SyntaxError: {
    explanation: "Python couldn't understand the structure of the code, so it stopped before running it.",
    question: 'Look at the line indicated in the traceback and the line just before it. What punctuation might be missing?',
    hint: 'Check for missing colons, quotes, and matching parentheses.',
    fixExplanation: 'Correct the syntax on the indicated line or the line before it. The exact correction depends on your code.',
  },
  IndentationError: {
    explanation: 'Python found a problem with indentation. Indentation tells Python which statements belong together.',
    question: 'Does the spacing on the indicated line match the other lines in the same block?',
    hint: 'Check that each block is consistently indented, usually with four spaces.',
    fixExplanation: 'Adjust the indentation so statements in the same block line up consistently.',
  },
  TabError: {
    explanation: 'Python found inconsistent use of tabs and spaces in the indentation.',
    question: 'Are the lines in this block indented using the same kind of whitespace?',
    hint: 'Turn on visible whitespace in your editor and look for a mixture of tabs and spaces.',
    fixExplanation: 'Use consistent indentation throughout the block; four spaces per level is the usual convention.',
  },
  ZeroDivisionError: {
    explanation: 'Your code tried to divide or take a remainder using zero as the divisor.',
    question: 'Which value is being used as the divisor, and how did it become zero?',
    hint: 'Look at the value to the right of /, //, or % before the operation.',
    fixExplanation: 'Check for a zero divisor before the operation and decide how your program should handle it.',
  },
  FileNotFoundError: {
    explanation: 'Python could not find a file or directory at the requested path.',
    question: 'Which path is the program using, and where is that file actually located?',
    hint: 'Relative paths are resolved from the current working directory, which may not be the script’s folder.',
    fixExplanation: 'Correct the path or working directory, or create the needed file when appropriate.',
  },
  PermissionError: {
    explanation: 'The operating system did not allow the requested file or other operation.',
    question: 'What resource is the program trying to access, and does your account have permission?',
    hint: 'Check the path and the access mode as well as the resource permissions.',
    fixExplanation: 'Use a resource you are allowed to access or ask an administrator to grant the appropriate permission.',
  },
  IsADirectoryError: {
    explanation: 'An operation expected a file, but the path refers to a directory.',
    question: 'Does the path point to the file you intended, or to the folder containing it?',
    hint: 'Check the complete path, including the filename.',
    fixExplanation: 'Supply the path to the intended file or use a directory-appropriate operation.',
  },
  NotADirectoryError: {
    explanation: 'An operation expected a directory, but part of the path is not a directory.',
    question: 'Which part of the path is a file where a folder was expected?',
    hint: 'Inspect the path one component at a time.',
    fixExplanation: 'Correct the path so each directory component refers to a real directory.',
  },
  OSError: {
    explanation: 'An operating-system operation failed, such as a file, device, or network operation.',
    question: 'Which operation failed, and what additional detail or error number appears in the message?',
    hint: 'Read the whole message and check the resource and environment involved.',
    fixExplanation: 'Address the specific system issue reported by the error and handle the failure if it can occur normally.',
  },
  ImportError: {
    explanation: 'Python had trouble importing a module or a name from a module.',
    question: 'Which module or name could not be imported, and is it available in the Python environment you are using?',
    hint: 'Check spelling, the module’s contents, and whether your own filenames shadow a module.',
    fixExplanation: 'Correct the import or make the required module and name available in the active environment.',
  },
  ModuleNotFoundError: {
    explanation: 'Python could not locate a module that your program tried to import.',
    question: 'Which module is missing, and is it installed in the same Python environment that runs your code?',
    hint: 'Check the module name and the interpreter or virtual environment selected in your editor.',
    fixExplanation: 'Correct the import name or install the required package in the active environment, following its documentation.',
  },
  AssertionError: {
    explanation: 'An assertion failed because its condition evaluated to false.',
    question: 'What condition is being asserted, and what are the values involved?',
    hint: 'Inspect the values immediately before the assert statement.',
    fixExplanation: 'Correct the underlying data or logic, or revise the assertion if the expectation was wrong.',
  },
  EOFError: {
    explanation: 'input() reached the end of the available input before it could read a line.',
    question: 'Is the program expecting more input than was provided?',
    hint: 'Check the input source and how many times your code calls input().',
    fixExplanation: 'Provide the expected input, or handle the end of input when it is a normal possibility.',
  },
  OverflowError: {
    explanation: 'The result of a calculation is too large for the operation or numeric representation being used.',
    question: 'Which calculation produced the error, and how large are its inputs?',
    hint: 'Inspect intermediate values and check whether the formula or input is larger than expected.',
    fixExplanation: 'Review the calculation and input range, and use an appropriate numeric representation or algorithm.',
  },
  RecursionError: {
    explanation: 'Python exceeded its maximum recursion depth, often because a function called itself too many times.',
    question: 'What stops the recursive calls, and does each call move closer to that stopping point?',
    hint: 'Trace a few calls by hand and look for a missing or unreachable base case.',
    fixExplanation: 'Correct the base case or progress toward it; for deep problems, consider an iterative approach.',
  },
  RuntimeError: {
    explanation: 'An operation encountered a runtime problem that does not fit another specific error type.',
    question: 'What does the error message say about the operation that failed?',
    hint: 'Read the full message and inspect the line and surrounding state.',
    fixExplanation: 'Use the specific message and the operation’s documentation to identify the appropriate change.',
  },
  UnicodeDecodeError: {
    explanation: 'Python could not decode some bytes using the selected text encoding.',
    question: 'Where did the bytes come from, and which encoding were they saved with?',
    hint: 'Check the encoding specified when opening or decoding the data.',
    fixExplanation: 'Decode the data with its actual encoding, or handle invalid data according to your application’s needs.',
  },
  UnicodeEncodeError: {
    explanation: 'Python could not represent some characters using the selected text encoding.',
    question: 'Which characters are being encoded, and which encoding is being used?',
    hint: 'Some encodings support fewer characters than UTF-8.',
    fixExplanation: 'Choose an encoding supported by the destination and capable of representing the text.',
  },
};

const genericGuide = {
  explanation: "Let's start with the exception line in the traceback. It usually names the error and gives a clue about what went wrong.",
  question: 'What error name and message do you see? Which line of your code does the traceback point to?',
  hint: 'Read the traceback from the bottom up, then compare the referenced line with the values and names in your code.',
  fixExplanation: 'Start at the indicated line and read the full error message. Compare the operation and its inputs with what it expects, correct the cause, and run the code again. The right change depends on your intent.',
};

export const hintLevels = [
  ['Locate the problem', 'Find where the mistake occurred'],
  ['Understand the mistake', 'Understand what went wrong'],
  ['Learn the concept', 'Understand the Python concept'],
  ['See how your code works', 'Explore what happens inside'],
  ['Think and try', 'Work toward your own solution'],
  ['Fix and verify', 'Review and test a possible correction'],
];

export function getConceptGuide(type, beginner = true) {
  const guide = Object.hasOwn(guides, type) ? guides[type] : genericGuide;
  if (!beginner) return { term: type || 'Unknown exception', explanation: guide.explanation };
  const definitions = {
    IndexError: 'A list is an ordered collection. Its positions start at 0, so the first item is at index 0.',
    KeyError: 'A dictionary stores values by names called keys. Python cannot return a value for a key that is not stored.',
    ZeroDivisionError: 'A divisor is the value after the division symbol. Division is not valid when that value is zero.',
    NameError: 'A name is a variable or function that Python expects to find. It may be misspelled or not defined yet.',
    TypeError: 'A type is the kind of value, such as text or a number. Some operations require compatible types.',
  };
  return {
    term: type || 'Python error',
    explanation: definitions[type] || guide.explanation,
  };
}

const fixExamples = {
  NameError: 'score = 10\nprint(score)  # Use the same name where it is defined and used',
  UnboundLocalError: 'def total(start):\n    value = start\n    return value',
  TypeError: 'score = 10\nprint("Score: " + str(score))  # Convert a number to text',
  ValueError: 'text = "12"\nif text.isdigit():\n    number = int(text)\nelse:\n    print("Enter a whole number")',
  IndexError: 'items = ["a", "b"]\nindex = 1\nif 0 <= index < len(items):\n    print(items[index])',
  KeyError: 'student = {"name": "Ari"}\nif "name" in student:\n    print(student["name"])',
  AttributeError: 'name = "Ari"\nif name is not None:\n    print(name.upper())',
  SyntaxError: 'if score > 0:\n    print("Positive")',
  IndentationError: 'if ready:\n    print("Ready")  # Indent statements inside the block',
  TabError: 'if ready:\n    print("Ready")  # Use consistent spaces for indentation',
  ZeroDivisionError: 'if divisor != 0:\n    result = numerator / divisor\nelse:\n    result = None  # Choose the right behavior for your program',
  AssertionError: 'actual = calculate()\nprint(actual)  # Compare this value with your expected result',
  RecursionError: 'def countdown(n):\n    if n <= 0:\n        return\n    countdown(n - 1)',
};

export function getFixSuggestion(issue, diagnosis, exampleFix) {
  if (issue.suggestion?.code) return issue.suggestion;
  if (exampleFix) {
    return { title: 'One possible fix', explanation: 'Compare this example with your code and decide if the change fits.', code: exampleFix };
  }
  if (issue.suggestion) return issue.suggestion;
  if (issue.type === 'PermissionError' && issue.message?.startsWith('This prototype does not allow')) {
    return { title: 'Check the runtime restriction', explanation: 'This prototype blocks that operation. If your trusted program needs it, use a suitable local Python environment instead.' };
  }
  return {
    title: 'A possible approach',
    explanation: diagnosis.fixExplanation,
    example: Object.hasOwn(fixExamples, issue.type) ? fixExamples[issue.type] : undefined,
  };
}

export function getAnalysis(code, error, examples) {
  const example = examples.find((item) => item.code.trim() === code.trim() && item.error.trim() === error.trim());
  if (example) return example;

  const lines = error.split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    const match = lines[i].match(/^\s*(?:[A-Za-z_]\w*\.)*([A-Za-z_]\w*(?:Error|Exception)|KeyboardInterrupt|StopIteration)(?::.*)?\s*$/);
    if (match) {
      const label = match[1];
      return { label, ...(Object.hasOwn(guides, label) ? guides[label] : genericGuide) };
    }
  }
  return { label: 'Your traceback', ...genericGuide };
}
