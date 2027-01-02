import { QUESTIONS, CATEGORIES } from "./quiz-bank.js";

export { CATEGORIES };

const BY_ID = new Map(QUESTIONS.map((item) => [item.id, item]));

export function questionCount() {
  return QUESTIONS.length;
}

export function publicQuestion(item) {
  return {
    id: item.id,
    category: item.category,
    difficulty: item.difficulty,
    q: item.q,
    choices: item.choices,
  };
}

export function dealQuiz({ categories, difficulty, seen, count = 8 }) {
  const wanted = new Set((categories || []).filter((id) => CATEGORIES.some((item) => item.id === id)));
  const level = ["easy", "medium", "hard"].includes(difficulty) ? difficulty : "";
  const blocked = new Set(seen || []);
  let pool = QUESTIONS.filter((item) => {
    if (wanted.size && !wanted.has(item.category)) return false;
    if (level && item.difficulty !== level) return false;
    if (blocked.has(item.id)) return false;
    return true;
  });
  if (pool.length < count) {
    pool = QUESTIONS.filter((item) => {
      if (wanted.size && !wanted.has(item.category)) return false;
      if (level && item.difficulty !== level) return false;
      return true;
    });
  }
  const picked = [];
  const copy = pool.slice();
  while (picked.length < count && copy.length) {
    const index = Math.floor(Math.random() * copy.length);
    picked.push(copy.splice(index, 1)[0]);
  }
  return picked;
}

export function gradeAnswer(questionId, choice) {
  const item = BY_ID.get(questionId);
  if (!item) return null;
  return Number(choice) === item.answer;
}
