/**
 * Sanity & quality checks for the built-in question bank. Run with: npm run check:questions
 * Fails (exit code 1) on any structural or answer-matching problem so bad questions never ship.
 */
import { ALL_REAL_CATEGORIES } from '../src/types/game';
import { ARABIC_LETTERS, isArabicAnswerMatch, QUESTIONS_BANK } from '../src/data/questionsBank';

const VALID_CATEGORIES = new Set<string>(ALL_REAL_CATEGORIES);

function normalize(text: string): string {
  return text
    .trim()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/\s+/g, ' ');
}

function stripAl(text: string): string {
  return text.startsWith('ال') && text.length > 3 ? text.slice(2) : text;
}

function startsWithLetter(word: string, letter: string): boolean {
  const target = letter === 'هـ' ? 'ه' : normalize(letter);
  const bare = word.trim().replace(/[\u064B-\u065F\u0670\u0640]/g, '');
  return normalize(stripAl(bare)).startsWith(target);
}

const errors: string[] = [];
const perLetter = new Map<string, number>();
const perCategory = new Map<string, number>();
const seenQuestions = new Set<string>();
const seenAnswers = new Set<string>();

for (const q of QUESTIONS_BANK) {
  const where = `[${q.letter}][${q.category}] ${q.question.slice(0, 42)}…`;
  perLetter.set(q.letter, (perLetter.get(q.letter) ?? 0) + 1);
  perCategory.set(q.category, (perCategory.get(q.category) ?? 0) + 1);

  if (!(ARABIC_LETTERS as readonly string[]).includes(q.letter)) {
    errors.push(`${where}: unknown letter ${q.letter}`);
  }
  if (!VALID_CATEGORIES.has(q.category)) {
    errors.push(`${where}: unknown category ${q.category}`);
  }
  if (!q.hint.trim()) errors.push(`${where}: missing hint`);
  if (q.question.length > 230) {
    errors.push(`${where}: question too long (${q.question.length})`);
  }

  if (!startsWithLetter(q.answer, q.letter)) {
    errors.push(`${where}: answer «${q.answer}» does not start with ${q.letter}`);
  }
  for (const w of q.wrongChoices) {
    if (!startsWithLetter(w, q.letter)) {
      errors.push(`${where}: wrong choice «${w}» does not start with ${q.letter}`);
    }
  }

  const choiceKeys = [q.answer, ...q.wrongChoices].map((c) => stripAl(normalize(c)));
  if (new Set(choiceKeys).size !== 4) {
    errors.push(
      `${where}: duplicate choices ${JSON.stringify([q.answer, ...q.wrongChoices])}`
    );
  }

  const qKey = normalize(q.question);
  if (seenQuestions.has(qKey)) errors.push(`${where}: duplicate question text`);
  seenQuestions.add(qKey);

  const aKey = `${q.letter}:${stripAl(normalize(q.answer))}`;
  if (seenAnswers.has(aKey)) {
    errors.push(`${where}: duplicate answer «${q.answer}» for letter ${q.letter}`);
  }
  seenAnswers.add(aKey);

  if (!isArabicAnswerMatch(q.answer, q.answer, q.acceptedAnswers)) {
    errors.push(`${where}: exact answer «${q.answer}» failed self-match!`);
  }
}

for (const letter of ARABIC_LETTERS) {
  const count = perLetter.get(letter) ?? 0;
  if (count < 25) {
    errors.push(`letter ${letter} has only ${count} questions (expected >= 25)`);
  }
}

console.log(`Total questions: ${QUESTIONS_BANK.length}`);
console.log(
  'Per letter:',
  [...perLetter.entries()].map(([l, n]) => `${l}:${n}`).join(' ')
);
console.log('Per category:', Object.fromEntries(perCategory));

if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('All checks passed with zero duplicates!');
