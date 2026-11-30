/**
 * Persistent rolling memory of recently seen question IDs in localStorage
 * so consecutive rooms and sessions keep serving fresh questions.
 */
const SEEN_STORAGE_KEY = 'huroof:seenQuestions:v1';
export const MAX_SEEN_QUESTIONS = 450;

export function loadSeenQuestionIds(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SEEN_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is string => typeof item === 'string' && item.length > 0)
      .slice(-MAX_SEEN_QUESTIONS);
  } catch {
    return [];
  }
}

export function recordSeenQuestionId(id: string | null | undefined): void {
  if (!id || typeof window === 'undefined') return;
  try {
    const current = loadSeenQuestionIds();
    const filtered = current.filter((existing) => existing !== id);
    filtered.push(id);
    const trimmed = filtered.slice(-MAX_SEEN_QUESTIONS);
    window.localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    /* ignore storage quota / private mode errors */
  }
}

export function clearSeenQuestionIds(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SEEN_STORAGE_KEY);
  } catch {
    /* ignore */
  }
}
