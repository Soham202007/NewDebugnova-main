export const exercises = [
  {
    id: 'class-averages', name: 'Build a class report', category: 'Nested data & edge cases',
    description: 'Return a dictionary of student names and their average scores, rounded to two decimal places. Use None for students with no scores.',
    code: 'def class_averages(students):\n    averages = {}\n    for name, scores in students.items():\n        total = 0\n        for i in range(len(scores) + 1):\n            total += scores[i]\n        averages[name] = round(total / len(scores), 2)\n    return averages\n\nstudents = {"Maya": [80, 85, 90], "Leo": [70, 75], "Ari": []}\nprint(class_averages(students))',
    fix: 'def class_averages(students):\n    averages = {}\n    for name, scores in students.items():\n        total = 0\n        for i in range(len(scores)):\n            total += scores[i]\n        averages[name] = round(total / len(scores), 2) if scores else None\n    return averages\n\nstudents = {"Maya": [80, 85, 90], "Leo": [70, 75], "Ari": []}\nprint(class_averages(students))',
  },
  {
    id: 'total', name: 'Add up scores', category: 'Loops & variables',
    code: 'def total_score(scores):\n    total = 0\n    for s in scores:\n        total = total + s\n    return totl\n\nprint(total_score([3, 4, 5]))',
    fix: 'def total_score(scores):\n    total = 0\n    for s in scores:\n        total = total + s\n    return total\n\nprint(total_score([3, 4, 5]))',
  },
  {
    id: 'even', name: 'Check for an even number', category: 'Conditions',
    code: 'def is_even(number):\n    return number % 2 == 1\n\nprint(is_even(4))',
    fix: 'def is_even(number):\n    return number % 2 == 0\n\nprint(is_even(4))',
  },
  {
    id: 'average', name: 'Find the average', category: 'Lists & arithmetic',
    code: 'def average(numbers):\n    return sum(numbers)\n\nprint(average([2, 4, 6]))',
    fix: 'def average(numbers):\n    return sum(numbers) / len(numbers)\n\nprint(average([2, 4, 6]))',
  },
];

export const evaluations = [
  { name: 'Missing colon', kind: 'syntax', type: 'SyntaxError', code: 'if True\n    print("hi")' },
  { name: 'Unclosed parenthesis', kind: 'syntax', type: 'SyntaxError', code: 'print("hello"' },
  { name: 'Missing indentation', kind: 'syntax', type: 'IndentationError', code: 'if True:\nprint("hello")' },
  { name: 'Unknown variable', kind: 'runtime', type: 'NameError', code: 'print(missing)' },
  { name: 'Divide by zero', kind: 'runtime', type: 'ZeroDivisionError', code: 'print(4 / 0)' },
  { name: 'Missing key', kind: 'runtime', type: 'KeyError', code: 'print({}["missing"])' },
  { name: 'Wrong even check', kind: 'logic', type: 'TestFailure', code: exercises.find((item) => item.id === 'even').code, exercise: 'even' },
  { name: 'Wrong average', kind: 'logic', type: 'TestFailure', code: exercises.find((item) => item.id === 'average').code, exercise: 'average' },
  { name: 'Wrong total', kind: 'logic', type: 'TestFailure', code: 'def total_score(scores):\n    return 0', exercise: 'total' },
];
