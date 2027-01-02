export const QUIZ = [
  {
    q: "In old money slang, what did “breaking a bill” usually mean?",
    choices: ["Setting it on fire", "Making change", "Framing it", "Mailing it to the moon"],
    answer: 1,
  },
  {
    q: "A “bank holiday” originally meant the bank was…",
    choices: ["Throwing a parade", "Closed", "Giving away hats", "Printing jokes"],
    answer: 1,
  },
  {
    q: "What does HODL poke fun at?",
    choices: ["A typo that became a lifestyle", "A type of sandwich", "A printer jam", "A quiet library"],
    answer: 0,
  },
  {
    q: "“Paper hands” is a joke about someone who…",
    choices: ["Folds origami", "Sells at the first wobble", "Prints newspapers", "Wears gloves"],
    answer: 1,
  },
  {
    q: "Before coins, some places used which of these as money?",
    choices: ["Only glitter", "Shells, salt, or metal scraps", "Wi-Fi passwords", "Signed selfies"],
    answer: 1,
  },
  {
    q: "DYOR is a reminder to…",
    choices: ["Do your own research", "Dance on your roof", "Draw your own rocket", "Delete your old receipts"],
    answer: 0,
  },
  {
    q: "A “whale” in market slang is…",
    choices: ["A very large holder", "A boat that prints cash", "A type of wallet zipper", "A rainy Tuesday"],
    answer: 0,
  },
  {
    q: "Why do some bills have tiny serial numbers?",
    choices: ["To tell copies apart", "To hide a pizza recipe", "To count the clouds", "To name the printer’s cat"],
    answer: 0,
  },
  {
    q: "FOMO is the feeling that…",
    choices: ["The soup is cold", "You might miss the exciting thing", "Your shoes are famous", "The printer needs a nap"],
    answer: 1,
  },
];

export function publicQuiz() {
  return QUIZ.map((item) => ({ q: item.q, choices: item.choices }));
}

export function gradeQuiz(answers) {
  if (!Array.isArray(answers) || answers.length !== QUIZ.length) return null;
  let score = 0;
  for (let i = 0; i < QUIZ.length; i += 1) {
    if (Number(answers[i]) === QUIZ[i].answer) score += 1;
  }
  return score;
}
