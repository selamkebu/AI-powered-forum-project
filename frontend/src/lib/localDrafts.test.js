// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  clearLocalDraft,
  getAnswerDraftKey,
  getQuestionDraftKey,
  readLocalDraft,
  saveLocalDraft,
} from "./localDrafts.js";

afterEach(() => {
  window.localStorage.clear();
});

describe("local draft storage", () => {
  it("keeps question and answer drafts scoped by user and question", () => {
    expect(getQuestionDraftKey(12)).not.toBe(getQuestionDraftKey(13));
    expect(getAnswerDraftKey(12, "first")).not.toBe(
      getAnswerDraftKey(12, "second"),
    );
    expect(getAnswerDraftKey(12, "first")).not.toBe(
      getAnswerDraftKey(13, "first"),
    );
  });

  it("saves, restores, and clears a draft", () => {
    const key = getQuestionDraftKey(12);
    const value = { formData: { title: "React state", content: "Details" } };

    expect(saveLocalDraft(key, value)).toBeNull();
    expect(readLocalDraft(key)).toEqual({ value, error: null });
    expect(clearLocalDraft(key)).toBeNull();
    expect(readLocalDraft(key)).toEqual({ value: null, error: null });
  });

  it("reports invalid stored JSON instead of silently restoring an empty draft", () => {
    const key = getQuestionDraftKey(12);
    window.localStorage.setItem(key, "{");

    expect(readLocalDraft(key)).toEqual({
      value: null,
      error: "A saved draft could not be read from this browser.",
    });
  });
});
