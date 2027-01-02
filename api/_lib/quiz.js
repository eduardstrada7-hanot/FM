import { CATEGORIES as HOUSE_CATEGORIES } from "./quiz-bank.js";
import money from "./quiz-shards/money.json" with { type: "json" };
import crypto from "./quiz-shards/crypto.json" with { type: "json" };
import animals from "./quiz-shards/animals.json" with { type: "json" };
import movies from "./quiz-shards/movies.json" with { type: "json" };
import history from "./quiz-shards/history.json" with { type: "json" };
import science from "./quiz-shards/science.json" with { type: "json" };
import geography from "./quiz-shards/geography.json" with { type: "json" };
import sports from "./quiz-shards/sports.json" with { type: "json" };
import music from "./quiz-shards/music.json" with { type: "json" };
import food from "./quiz-shards/food.json" with { type: "json" };
import space from "./quiz-shards/space.json" with { type: "json" };
import pop from "./quiz-shards/pop.json" with { type: "json" };

const SHARDS = [money, crypto, animals, movies, history, science, geography, sports, music, food, space, pop];
const QUESTIONS = SHARDS.flatMap((shard) => (Array.isArray(shard?.questions) ? shard.questions : []));
const COUNTS = QUESTIONS.reduce((map, item) => {
  map[item.category] = (map[item.category] || 0) + 1;
  return map;
}, {});
export const CATEGORIES = HOUSE_CATEGORIES.map((item) => ({ ...item, count: COUNTS[item.id] || 0 }));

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
    image: item.image || `/quiz/${item.category || "pop"}.svg`,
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

export function questionById(questionId) {
  return BY_ID.get(questionId) || null;
}

export function gradeAnswer(questionId, choice) {
  const item = BY_ID.get(questionId);
  if (!item) return null;
  return Number(choice) === item.answer;
}
