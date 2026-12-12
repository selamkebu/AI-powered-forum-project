const DRAFT_PREFIX = "evangadi:local-draft:v1";

export function getQuestionDraftKey(userId) {
  if (userId === null || userId === undefined) return null;
  return `${DRAFT_PREFIX}:question:${encodeURIComponent(String(userId))}`;
}

export function getAnswerDraftKey(userId, questionHash) {
  if (
    userId === null ||
    userId === undefined ||
    !questionHash
  ) {
    return null;
  }
  return `${DRAFT_PREFIX}:answer:${encodeURIComponent(String(userId))}:${encodeURIComponent(questionHash)}`;
}

export function readLocalDraft(key) {
  if (!key) return { value: null, error: null };

  try {
    const stored = window.localStorage.getItem(key);
    return {
      value: stored === null ? null : JSON.parse(stored),
      error: null,
    };
  } catch {
    return {
      value: null,
      error: "A saved draft could not be read from this browser.",
    };
  }
}

export function saveLocalDraft(key, value) {
  if (!key) return "Draft saving is unavailable for this account.";

  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return null;
  } catch {
    return "Could not save your draft on this device.";
  }
}

export function clearLocalDraft(key) {
  if (!key) return null;

  try {
    window.localStorage.removeItem(key);
    return null;
  } catch {
    return "Could not clear the saved draft from this device.";
  }
}
