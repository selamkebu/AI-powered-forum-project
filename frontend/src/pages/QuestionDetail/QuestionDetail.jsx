import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import MDEditor, { commands } from "@uiw/react-md-editor";
import {
  ArrowLeft,
  MessageSquare,
  RefreshCw,
  Share2,
  Copy,
  Sparkles,
  Bookmark,
  Pencil,
  Send,
  Trash2,
} from "lucide-react";
import Avatar from "react-avatar";
import {
  FaRegThumbsUp,
  FaThumbsUp,
  FaRegThumbsDown,
  FaThumbsDown,
} from "react-icons/fa";
import {
  getSingleQuestion,
  getRelatedQuestions,
  updateQuestion,
  deleteQuestion,
  questionService,
} from "../../services/question/question.service.js";
import {
  assessAnswerFit,
  postAnswer,
  updateAnswer,
  deleteAnswer,
  voteOnAnswer,
} from "../../services/answer/answer.service.js";
import {
  toggleBookmark,
  getUserBookmarks,
} from "../../services/bookmark/bookmark.service.js";

import { useAuth } from "../../contexts/AuthContext";
import {
  clearLocalDraft,
  getAnswerDraftKey,
  readLocalDraft,
  saveLocalDraft,
} from "../../lib/localDrafts.js";
import styles from "./QuestionDetail.module.css";

function AnswerCard({ answer, onVoteChange, children }) {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [voteState, setVoteState] = useState({
    upvotes: Number(answer.upvotes) || 0,
    downvotes: Number(answer.downvotes) || 0,
    userVote: Number(answer.userVote) || 0,
  });
  const [isVoting, setIsVoting] = useState(false);
  const [voteError, setVoteError] = useState("");
  const isOwnAnswer = Number(answer.author?.id) === Number(user?.id);

  async function handleVote(value) {
    setVoteError("");
    if (!isAuthenticated) {
      navigate("/auth");
      return;
    }
    if (isOwnAnswer) return;

    setIsVoting(true);
    try {
      const result = await voteOnAnswer(answer.answerId ?? answer.id, value);
      setVoteState({
        upvotes: result.upvotes,
        downvotes: result.downvotes,
        userVote: result.userVote,
      });
      onVoteChange?.();
    } catch (error) {
      setVoteError(error.message || "Failed to record vote.");
    } finally {
      setIsVoting(false);
    }
  }

  return (
    <div className={styles.answer}>
      <div className={styles.credentials}>
        <div>
          <Avatar name={fullName(answer.author)} size="40" round />
        </div>
        <div>
          <p className={styles.name}>{fullName(answer.author)}</p>
          <p className={styles.date}>Posted {formatDate(answer.createdAt)}</p>
        </div>
      </div>
      <ReactMarkdown>{answer.content}</ReactMarkdown>
      {wasEdited(answer) && (
        <p className={styles.editedLabel}>Edited</p>
      )}
      <div className={styles.answerVoteRow}>
        <button
          type="button"
          className={`${styles.answerVoteButton} ${
            voteState.userVote === 1 ? styles.answerVoteButtonActive : ""
          }`}
          onClick={() => handleVote(1)}
          disabled={isVoting || isOwnAnswer}
          aria-label="Upvote answer"
          aria-pressed={voteState.userVote === 1}
        >
          {voteState.userVote === 1 ? (
            <FaThumbsUp aria-hidden />
          ) : (
            <FaRegThumbsUp aria-hidden />
          )}
          <span>{voteState.upvotes}</span>
        </button>
        <button
          type="button"
          className={`${styles.answerVoteButton} ${
            voteState.userVote === -1 ? styles.answerVoteButtonActive : ""
          }`}
          onClick={() => handleVote(-1)}
          disabled={isVoting || isOwnAnswer}
          aria-label="Downvote answer"
          aria-pressed={voteState.userVote === -1}
        >
          {voteState.userVote === -1 ? (
            <FaThumbsDown aria-hidden />
          ) : (
            <FaRegThumbsDown aria-hidden />
          )}
          <span>{voteState.downvotes}</span>
        </button>
        {voteError && (
          <p className={styles.answerVoteError} role="alert">
            {voteError}
          </p>
        )}
      </div>
      {children}
    </div>
  );
}

function fullName(author) {
  return `${author?.firstName ?? ""} ${author?.lastName ?? ""}`.trim();
}

function formatDate(date) {
  return new Date(date).toLocaleDateString();
}

function wasEdited(item) {
  if (item?.wasEdited) return true;

  const createdAt = new Date(item?.createdAt).getTime();
  const updatedAt = new Date(item?.updatedAt).getTime();
  return Number.isFinite(createdAt) && updatedAt > createdAt;
}

function QuestionDetail() {
  let { questionHash } = useParams();
  let location = useLocation();
  let navigate = useNavigate();
  let navigate1 = useNavigate();
  let location1 = useLocation();
  let { user: currentUser, isAuthenticated } = useAuth();
  let answerDraftKey = getAnswerDraftKey(currentUser?.id, questionHash);
  let contributeSectionRef = useRef(null);
  let shareMenuRef = useRef(null);
  let [initialAnswerDraft] = useState(() => readLocalDraft(answerDraftKey));
  let initialAnswerText =
    typeof initialAnswerDraft.value?.text === "string"
      ? initialAnswerDraft.value.text
      : "";
  let [answerDraft, setAnswerDraft] = useState(() => ({
    key: answerDraftKey,
    text: initialAnswerText,
  }));
  let [answerDraftSaveStatus, setAnswerDraftSaveStatus] = useState(() =>
    initialAnswerDraft.error
      ? "error"
      : initialAnswerText.trim()
        ? "saved"
        : "idle",
  );
  if (answerDraft.key !== answerDraftKey) {
    const restored = readLocalDraft(answerDraftKey);
    const text =
      typeof restored.value?.text === "string" ? restored.value.text : "";
    setAnswerDraft({ key: answerDraftKey, text });
    setAnswerDraftSaveStatus(
      restored.error ? "error" : text.trim() ? "saved" : "idle",
    );
  }
  let answerText =
    answerDraft.key === answerDraftKey ? answerDraft.text : "";
  let shouldPersistAnswerDraftRef = useRef(Boolean(initialAnswerText.trim()));
  let answerDraftTimeoutRef = useRef(null);
  let latestAnswerDraftRef = useRef(answerDraft);
  let [question, setQuestion] = useState(null);
  let [answers, setAnswers] = useState([]);
  let [answerSort, setAnswerSort] = useState("newest");
  let [isSortingAnswers, setIsSortingAnswers] = useState(false);
  let [answerSortError, setAnswerSortError] = useState("");
  let [answerRankingIsStale, setAnswerRankingIsStale] = useState(false);
  let [related, setRelated] = useState([]);
  let [isLoading, setIsLoading] = useState(true);
  let [error, setError] = useState();

  //contribute an answer for a question
  let [isPosting, setIsPosting] = useState(false);
  let [postError, setPostError] = useState("");
  let [postSuccess, setPostSuccess] = useState(false);

  useEffect(() => {
    latestAnswerDraftRef.current = answerDraft;

    if (!answerText.trim()) {
      shouldPersistAnswerDraftRef.current = false;
      return;
    }

    shouldPersistAnswerDraftRef.current = true;
    const timeoutId = window.setTimeout(() => {
      const saveError = saveLocalDraft(answerDraftKey, { text: answerText });
      setAnswerDraftSaveStatus(saveError ? "error" : "saved");
      if (answerDraftTimeoutRef.current === timeoutId) {
        answerDraftTimeoutRef.current = null;
      }
    }, 350);
    answerDraftTimeoutRef.current = timeoutId;

    return () => window.clearTimeout(timeoutId);
  }, [answerDraft, answerDraftKey, answerText]);

  useEffect(
    () => () => {
      if (answerDraftTimeoutRef.current) {
        window.clearTimeout(answerDraftTimeoutRef.current);
      }
      const pendingDraft = latestAnswerDraftRef.current;
      if (
        shouldPersistAnswerDraftRef.current &&
        pendingDraft.key === answerDraftKey &&
        pendingDraft.text.trim()
      ) {
        saveLocalDraft(answerDraftKey, { text: pendingDraft.text });
      }
    },
    [answerDraftKey],
  );

  useEffect(() => {
    if (!postSuccess) return;

    const timeoutId = window.setTimeout(() => setPostSuccess(false), 4000);
    return () => window.clearTimeout(timeoutId);
  }, [postSuccess]);

  //check if answer is fit for the question
  let [fitResult, setFitResult] = useState(null);
  let [isChecking, setIsChecking] = useState(false);
  let [fitError, setFitError] = useState("");
  let [fitColor, setFitColor] = useState("");
  let [voteState, setVoteState] = useState({
    upvotes: 0,
    downvotes: 0,
    userVote: 0,
  });
  let [isVoting, setIsVoting] = useState(false);
  let [voteError, setVoteError] = useState("");

  // --- EDIT QUESTION STATE ---
  let [isEditingQuestion, setIsEditingQuestion] = useState(false);
  let [editTitle, setEditTitle] = useState("");
  let [editContent, setEditContent] = useState("");
  let [questionError, setQuestionError] = useState("");
  let [questionDeleteError, setQuestionDeleteError] = useState("");
  let [isDeletingQuestion, setIsDeletingQuestion] = useState(false);
  let [isQuestionDeleteConfirming, setIsQuestionDeleteConfirming] =
    useState(false);

  // --- EDIT ANSWER STATE ---
  let [editingAnswerId, setEditingAnswerId] = useState(null);
  let [editAnswerContent, setEditAnswerContent] = useState("");
  let [answerError, setAnswerError] = useState("");
  let [answerDeleteError, setAnswerDeleteError] = useState("");
  let [answerDeleteErrorId, setAnswerDeleteErrorId] = useState(null);
  let [deletingAnswerId, setDeletingAnswerId] = useState(null);

  // --- BOOKMARK STATE ---
  let [isBookmarked, setIsBookmarked] = useState(false);
  let [isBookmarkLoading, setIsBookmarkLoading] = useState(false);
  let [isSharing, setIsSharing] = useState(false);
  let [isShareMenuOpen, setIsShareMenuOpen] = useState(false);
  let [shareStatus, setShareStatus] = useState("");
  let [shareError, setShareError] = useState(false);

  useEffect(() => {
    if (!isShareMenuOpen) return;

    function closeShareMenu(event) {
      if (!shareMenuRef.current?.contains(event.target)) {
        setIsShareMenuOpen(false);
      }
    }

    function closeShareMenuOnEscape(event) {
      if (event.key === "Escape") setIsShareMenuOpen(false);
    }

    document.addEventListener("pointerdown", closeShareMenu);
    document.addEventListener("keydown", closeShareMenuOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeShareMenu);
      document.removeEventListener("keydown", closeShareMenuOnEscape);
    };
  }, [isShareMenuOpen]);

  useEffect(() => {
    if (!shareStatus) return;

    const timeoutId = window.setTimeout(() => setShareStatus(""), 3000);
    return () => window.clearTimeout(timeoutId);
  }, [shareStatus]);

  useEffect(() => {
    async function mount() {
      setIsLoading(true);
      setError("");
      try {
        const questionData = await getSingleQuestion(questionHash, "newest");
        setQuestion(questionData.question);
        setVoteState({
          upvotes: Number(questionData.question.upvotes) || 0,
          downvotes: Number(questionData.question.downvotes) || 0,
          userVote: Number(questionData.question.userVote) || 0,
        });
        setAnswers(questionData.answers ?? []);

        // Check if user has bookmarked this question
        try {
          const userBookmarks = await getUserBookmarks();
          const hasBookmark = userBookmarks.some(
            (b) => b.id === questionData.question.id,
          );
          setIsBookmarked(hasBookmark);
        } catch (bmErr) {
          console.error("Failed to load bookmark status", bmErr);
        }
      } catch (err) {
        setError("Failed to load question details.");
        setIsLoading(false);
        return;
      }

      try {
        const relatedData = await getRelatedQuestions(questionHash);
        setRelated(
          Array.isArray(relatedData) ? relatedData : (relatedData?.data ?? []),
        );
      } catch (err) {
        setRelated([]);
      }

      setIsLoading(false);
    }

    mount();
  }, [questionHash]);

  useEffect(() => {
    if (isLoading) return;

    const answerId = location.hash.match(/^#answer-(\d+)$/)?.[1];
    if (!answerId) return;

    document.getElementById(`answer-${answerId}`)?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
  }, [location.hash, answers, isLoading]);

  let isOwnQuestion =
    Number(question?.author?.id) === Number(currentUser?.id);
  let isAdmin = String(currentUser?.role || "").toLowerCase() === "admin";
  let canEditQuestion = isOwnQuestion || isAdmin;

  let canSubmit = answerText.trim().length >= 20;

  async function handleAnswerSort(nextSort, forceRefresh = false) {
    if ((!forceRefresh && nextSort === answerSort) || isSortingAnswers) return;

    setIsSortingAnswers(true);
    setAnswerSortError("");
    try {
      const questionData = await getSingleQuestion(questionHash, nextSort);
      setAnswers(questionData.answers ?? []);
      setAnswerSort(nextSort);
      setAnswerRankingIsStale(false);
    } catch (error) {
      setAnswerSortError(error.message || "Could not sort answers.");
    } finally {
      setIsSortingAnswers(false);
    }
  }

  async function handleVote(value) {
    setVoteError("");
    if (!isAuthenticated) {
      navigate("/auth");
      return;
    }
    if (isOwnQuestion) return;

    setIsVoting(true);
    try {
      const result = await questionService.voteOnQuestion(
        question.questionHash,
        value,
      );
      setVoteState({
        upvotes: result.upvotes,
        downvotes: result.downvotes,
        userVote: result.userVote,
      });
    } catch (error) {
      setVoteError(error.message || "Failed to record vote.");
    } finally {
      setIsVoting(false);
    }
  }

  function handleAnswerTextChange(text) {
    const updatedDraft = { key: answerDraftKey, text: text ?? "" };
    latestAnswerDraftRef.current = updatedDraft;
    if (updatedDraft.text.trim()) {
      shouldPersistAnswerDraftRef.current = true;
      setAnswerDraftSaveStatus("saving");
    } else {
      shouldPersistAnswerDraftRef.current = false;
      if (answerDraftTimeoutRef.current) {
        window.clearTimeout(answerDraftTimeoutRef.current);
        answerDraftTimeoutRef.current = null;
      }
      const clearError = clearLocalDraft(answerDraftKey);
      setAnswerDraftSaveStatus(clearError ? "error" : "idle");
    }
    setAnswerDraft(updatedDraft);
  }

  function clearAnswerDraft() {
    shouldPersistAnswerDraftRef.current = false;
    if (answerDraftTimeoutRef.current) {
      window.clearTimeout(answerDraftTimeoutRef.current);
      answerDraftTimeoutRef.current = null;
    }
    const clearError = clearLocalDraft(answerDraftKey);
    const clearedDraft = { key: answerDraftKey, text: "" };
    latestAnswerDraftRef.current = clearedDraft;
    setAnswerDraft(clearedDraft);
    setAnswerDraftSaveStatus(clearError ? "error" : "idle");
  }

  // on click of the post button the answer will be posted as an answer
  async function handlePostAnswer() {
    setIsPosting(true);
    setPostError("");
    setPostSuccess(false);
    try {
      const newAnswer = await postAnswer(question.id, answerText);
      setAnswers((prev) => [...prev, newAnswer]);
      clearAnswerDraft();
      setFitResult(null);
      setPostSuccess(true);
    } catch (err) {
      setPostError("Failed to post answer. Please try again.");
    } finally {
      setIsPosting(false);
    }
  }

  async function handleFitCheck() {
    if (!canSubmit) return;
    setIsChecking(true);
    setFitError("");
    setFitResult(null);
    try {
      const fitData = await assessAnswerFit(questionHash, answerText);
      setFitResult(fitData);
      if (fitData.level == "weak") {
        setFitColor("red");
      } else if (fitData.level == "partial") {
        setFitColor("grey");
      } else {
        setFitColor("green");
      }
    } catch (error) {
      setFitError("Could not check your draft. Please try again.");
    } finally {
      setIsChecking(false);
    }
  }

  // --- EDIT QUESTION HANDLER ---
  async function handleQuestionSave() {
    setQuestionError("");
    try {
      const response = await updateQuestion(questionHash, editTitle, editContent);
      const updatedQuestion = response?.data ?? response;
      setQuestion((prev) => ({
        ...prev,
        title: editTitle,
        content: editContent,
        updatedAt: updatedQuestion?.updatedAt ?? prev.updatedAt,
        wasEdited: true,
      }));
      setIsEditingQuestion(false);
    } catch (err) {
      setQuestionError(err.message);
    }
  }

  function handleQuestionDelete() {
    setQuestionDeleteError("");
    setIsQuestionDeleteConfirming(true);
  }

  async function confirmQuestionDelete() {
    setQuestionDeleteError("");
    setIsDeletingQuestion(true);
    try {
      await deleteQuestion(questionHash);
      navigate("/dashboard", {
        replace: true,
        state: { deleteSuccess: "Question deleted successfully." },
      });
    } catch (error) {
      setQuestionDeleteError(error.message || "Failed to delete question.");
      setIsQuestionDeleteConfirming(false);
    } finally {
      setIsDeletingQuestion(false);
    }
  }

  // --- EDIT ANSWER HANDLER ---
  async function handleAnswerSave(answerId) {
    setAnswerError("");
    try {
      const updatedAnswer = await updateAnswer(answerId, editAnswerContent);
      setAnswers((prev) =>
        prev.map((ans) =>
          Number(ans.id) === Number(answerId)
            ? {
                ...ans,
                content: editAnswerContent,
                updatedAt: updatedAnswer?.updatedAt ?? ans.updatedAt,
                wasEdited: true,
              }
            : ans,
        ),
      );
      setEditingAnswerId(null);
    } catch (err) {
      setAnswerError(err.message);
    }
  }

  async function handleAnswerDelete(answerId) {
    if (deletingAnswerId !== null) return;
    if (!window.confirm("Delete this answer? This action cannot be undone.")) {
      return;
    }

    setAnswerDeleteError("");
    setAnswerDeleteErrorId(null);
    setDeletingAnswerId(answerId);
    try {
      await deleteAnswer(answerId);
      setAnswers((previous) =>
        previous.filter((answer) => Number(answer.id) !== Number(answerId)),
      );
      setAnswerRankingIsStale(true);
      if (Number(editingAnswerId) === Number(answerId)) {
        setEditingAnswerId(null);
        setEditAnswerContent("");
      }
    } catch (error) {
      setAnswerDeleteError(error.message || "Failed to delete answer.");
      setAnswerDeleteErrorId(answerId);
    } finally {
      setDeletingAnswerId(null);
    }
  }

  // --- BOOKMARK HANDLER ---
  async function handleBookmarkToggle() {
    if (isBookmarkLoading) return;
    setIsBookmarkLoading(true);
    try {
      const result = await toggleBookmark(question.id);
      setIsBookmarked(result.bookmarked);
    } catch (err) {
      alert(err.message);
    } finally {
      setIsBookmarkLoading(false);
    }
  }

  async function handleCopyQuestionUrl() {
    if (!question || isSharing) return;

    setIsSharing(true);
    setIsShareMenuOpen(false);
    setShareStatus("");
    setShareError(false);
    const url = new URL(
      `/question/${question.questionHash}`,
      window.location.origin,
    ).toString();

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }

      await navigator.clipboard.writeText(url);
      setShareStatus("Question link copied to clipboard.");
    } catch (error) {
      console.error("Unable to copy question URL:", error);
      setShareError(true);
      setShareStatus("Unable to copy the link. You can copy it from your browser.");
    } finally {
      setIsSharing(false);
    }
  }

  if (isLoading) {
    return (
      <div
        className={styles.detailLoading}
        role="status"
        aria-label="Loading question details"
        aria-busy="true"
      >
        <div className={styles.detailLoadingCard} aria-hidden="true">
          <span className={`${styles.detailPlaceholder} ${styles.detailAvatar}`} />
          <span className={`${styles.detailPlaceholder} ${styles.detailTitle}`} />
          <span className={`${styles.detailPlaceholder} ${styles.detailLine}`} />
          <span className={`${styles.detailPlaceholder} ${styles.detailLineShort}`} />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`${styles.loadingError}`}>
        <p>{error}</p>
        <button
          onClick={() => navigate("/dashboard")}
          className={`${styles.postButton}`}
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  function handleReturnToCreateQuestion() {  
    const draft = location1.state?.draft;

    navigate1(
      location1.state?.returnTo || "/questions/ask",
      {
        state: { draft }
      }
    );
  };


  return (
    <div>
      <section>
        <Link to="/dashboard" className={`${styles.backToFeed}`}>
          <ArrowLeft size={16} />
          Back to feed
        </Link>
      </section>
      <section className={`${styles.top}`}>
        <div className={`${styles.question}`}>
          <div className={`${styles.credentials}`}>
            <div>
              <Avatar name={fullName(question.author)} size="40" round />
            </div>
            <div>
              <p className={`${styles.name}`}>{fullName(question.author)}</p>
              <p className={`${styles.date}`}>
                Posted {formatDate(question.createdAt)}
              </p>
            </div>
          </div>

          {isEditingQuestion ? (
            <div style={{ marginTop: "20px" }}>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px",
                  fontSize: "18px",
                  marginBottom: "10px",
                  borderRadius: "5px",
                  border: "1px solid #ccc",
                }}
              />
              <div className={styles.editMarkdownEditor}>
                <MDEditor
                  value={editContent}
                  onChange={(value) => setEditContent(value ?? "")}
                  preview="edit"
                  height={250}
                  commands={[
                    commands.bold,
                    commands.italic,
                    commands.divider,
                    commands.code,
                    commands.link,
                  ]}
                  extraCommands={[
                    {
                      name: "character-count",
                      keyCommand: "character-count",
                      icon: <p>{editContent.length} characters</p>,
                    },
                  ]}
                  textareaProps={{
                    placeholder:
                      "Edit your question details... Markdown is supported.",
                  }}
                />
              </div>
              {questionError && (
                <p className={styles.inlineError}>{questionError}</p>
              )}
              <div>
                <button
                  onClick={handleQuestionSave}
                  className={`${styles.postButton}`}
                  style={{ marginRight: "10px", marginTop: "10px" }}
                >
                  Save
                </button>
                <button
                  onClick={() => setIsEditingQuestion(false)}
                  className={`${styles.fitButton}`}
                  style={{ marginTop: "10px" }}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <h1 className={`${styles.title}`}>{question.title}</h1>
              <ReactMarkdown>{question.content}</ReactMarkdown>
              {wasEdited(question) && (
                <p className={styles.editedLabel}>Edited</p>
              )}
              {voteError && (
                <p className={`${styles.voteError}`} role="alert">
                  {voteError}
                </p>
              )}
            </>
          )}

          <div className={`${styles.extra}`}>
            <div className={`${styles.voteRow}`}>
              <button
                type="button"
                className={`${styles.voteButton} ${
                  voteState.userVote === 1 ? styles.voteButtonActive : ""
                }`}
                onClick={() => handleVote(1)}
                disabled={isVoting || isOwnQuestion}
                aria-label="Upvote question"
              >
                {voteState.userVote === 1 ? (
                  <FaThumbsUp aria-hidden />
                ) : (
                  <FaRegThumbsUp aria-hidden />
                )}
                <span>{voteState.upvotes}</span>
              </button>
              <button
                type="button"
                className={`${styles.voteButton} ${
                  voteState.userVote === -1 ? styles.voteButtonActive : ""
                }`}
                onClick={() => handleVote(-1)}
                disabled={isVoting || isOwnQuestion}
                aria-label="Downvote question"
              >
                {voteState.userVote === -1 ? (
                  <FaThumbsDown aria-hidden />
                ) : (
                  <FaRegThumbsDown aria-hidden />
                )}
                <span>{voteState.downvotes}</span>
              </button>
            </div>
            <div className={styles.share} ref={shareMenuRef}>
              <button
                type="button"
                onClick={() => {
                  setIsShareMenuOpen((isOpen) => !isOpen);
                  setShareStatus("");
                  setShareError(false);
                }}
                aria-haspopup="menu"
                aria-expanded={isShareMenuOpen}
                aria-controls="question-share-menu"
              >
                <Share2 size={16} />
                Share
              </button>
              {isShareMenuOpen && (
                <div
                  id="question-share-menu"
                  className={styles.shareMenu}
                  role="menu"
                  aria-label="Share question"
                >
                  <button
                    type="button"
                    className={styles.shareMenuItem}
                    onClick={handleCopyQuestionUrl}
                    disabled={isSharing}
                    role="menuitem"
                  >
                    <Copy size={16} aria-hidden />
                    {isSharing ? "Copying..." : "Copy URL"}
                  </button>
                </div>
              )}
            </div>

            {/* --- BOOKMARK BUTTON --- */}
            <button
              type="button"
              onClick={handleBookmarkToggle}
              disabled={isBookmarkLoading}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "5px",
                background: "none",
                border: "none",
                cursor: "pointer",
                color: isBookmarked ? "#ff9800" : "inherit",
                fontWeight: isBookmarked ? "bold" : "normal",
                marginLeft: "15px",
              }}
            >
              <Bookmark size={16} fill={isBookmarked ? "#ff9800" : "none"} />
              {isBookmarked ? "Saved" : "Save"}
            </button>

            {!isOwnQuestion && (
              <button
                type="button"
                className={styles.contributeButton}
                onClick={() =>
                  contributeSectionRef.current?.scrollIntoView({
                    behavior: "smooth",
                    block: "start",
                  })
                }
              >
                Contribute an answer
              </button>
            )}

            <button className={`${styles.comments}`}>
              <MessageSquare size={16} />
              {answers.length} Answers
            </button>
            {canEditQuestion && !isEditingQuestion && (
              <div className={styles.questionManagementActions}>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingQuestion(true);
                    setEditTitle(question.title);
                    setEditContent(question.content);
                  }}
                  className={styles.editIconButton}
                  aria-label="Edit question"
                  title="Edit question"
                >
                  <Pencil size={17} aria-hidden />
                </button>
                <button
                  type="button"
                  className={styles.deleteIconButton}
                  onClick={handleQuestionDelete}
                  disabled={isDeletingQuestion}
                  aria-label="Delete question"
                  title="Delete question"
                >
                  <Trash2 size={17} aria-hidden />
                </button>
              </div>
            )}
          </div>
          {shareStatus && (
            <p
              className={`${styles.shareFeedback} ${
                shareError ? styles.shareFeedbackError : ""
              }`}
              role={shareError ? "alert" : "status"}
            >
              {shareStatus}
            </p>
          )}
          {questionDeleteError && (
            <p className={styles.deleteError} role="alert">
              {questionDeleteError}
            </p>
          )}
          {isQuestionDeleteConfirming && (
            <div
              className={styles.deleteConfirmation}
              role="alertdialog"
              aria-labelledby="delete-question-confirmation"
            >
              <p id="delete-question-confirmation">
                Delete this question and all its answers? This action cannot be
                undone.
              </p>
              <div className={styles.deleteConfirmationActions}>
                <button
                  type="button"
                  className={styles.deleteConfirmButton}
                  onClick={confirmQuestionDelete}
                  disabled={isDeletingQuestion}
                >
                  {isDeletingQuestion ? "Deleting..." : "Delete"}
                </button>
                <button
                  type="button"
                  className={styles.deleteCancelButton}
                  onClick={() => setIsQuestionDeleteConfirming(false)}
                  disabled={isDeletingQuestion}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>

        <div className={`${styles.related}`}>
          <h2>Related Questions</h2>

          {related.map((relatedquestion) => (
            <div
              key={relatedquestion.id}
              className={`${styles.relatedQuestion}`}
            >
              <Link
                key={relatedquestion.id}
                to={`/question/${relatedquestion.questionHash}`}
              >
                <p className={`${styles.relatedtitle}`}>
                  {relatedquestion.title}
                </p>
                <p className={`${styles.date}`}>
                  {formatDate(relatedquestion.createdAt)}
                </p>
              </Link>
            </div>
          ))}
        </div>
      </section>
      <section>
        <div>
          <h2 className={`${styles.sectiontitle}`}>
            Community Answers ({answers.length})
          </h2>
          <nav className={styles.answerSort} aria-label="Sort answers">
            <button
              type="button"
              className={`${styles.answerSortLink} ${
                answerSort === "newest" ? styles.answerSortLinkActive : ""
              }`}
              onClick={() => handleAnswerSort("newest")}
              disabled={isSortingAnswers}
              aria-current={answerSort === "newest" ? "true" : undefined}
            >
              Newest
            </button>
            <button
              type="button"
              className={`${styles.answerSortLink} ${
                answerSort === "recommended" ? styles.answerSortLinkActive : ""
              }`}
              onClick={() => handleAnswerSort("recommended")}
              disabled={isSortingAnswers}
              aria-current={
                answerSort === "recommended" ? "true" : undefined
              }
            >
              Recommended
            </button>
            {answerSort === "recommended" && answerRankingIsStale && (
              <button
                type="button"
                className={styles.answerRankingRefresh}
                onClick={() => handleAnswerSort("recommended", true)}
                disabled={isSortingAnswers}
                aria-label="Refresh recommended answer ranking"
                title="Refresh recommended answer ranking"
              >
                <RefreshCw
                  size={16}
                  className={
                    isSortingAnswers
                      ? styles.answerRankingRefreshSpinning
                      : undefined
                  }
                  aria-hidden
                />
              </button>
            )}
          </nav>
          {answerSortError && (
            <p className={styles.answerSortError} role="alert">
              {answerSortError}
            </p>
          )}
          {answers.length === 0 ? (
            <div className={`${styles.noanswer}`}>
              <MessageSquare size={25} aria-hidden />
              <h3>No answers yet</h3>
              <p>Community replies will appear here when someone contributes.</p>
            </div>
          ) : (
            answers.map((givenanswers) => {
              let canEditAnswer =
                Number(givenanswers.author?.id) === Number(currentUser?.id) ||
                isAdmin;

              return (
                <div key={givenanswers.id} id={`answer-${givenanswers.id}`}>
                  <AnswerCard
                    answer={givenanswers}
                    onVoteChange={() => setAnswerRankingIsStale(true)}
                  >
                    {canEditAnswer && (
                      <>
                        {editingAnswerId === givenanswers.id && (
                          <div className={styles.answerEditForm}>
                            <div
                              className={styles.editMarkdownEditor}
                            >
                              <MDEditor
                                value={editAnswerContent}
                                onChange={(value) =>
                                  setEditAnswerContent(value ?? "")
                                }
                                preview="edit"
                                height={250}
                                commands={[
                                  commands.bold,
                                  commands.italic,
                                  commands.divider,
                                  commands.code,
                                  commands.link,
                                ]}
                                extraCommands={[
                                  {
                                    name: "character-count",
                                    keyCommand: "character-count",
                                    icon: (
                                      <p>{editAnswerContent.length} characters</p>
                                    ),
                                  },
                                ]}
                                textareaProps={{
                                  placeholder:
                                    "Edit your answer... Markdown is supported.",
                                }}
                              />
                            </div>
                            {answerError && (
                              <p className={styles.inlineError}>
                                {answerError}
                              </p>
                            )}
                          </div>
                        )}
                        <div className={styles.answerActions}>
                          {editingAnswerId === givenanswers.id ? (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  handleAnswerSave(givenanswers.id)
                                }
                                className={styles.postButton}
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingAnswerId(null)}
                                className={styles.fitButton}
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAnswerId(givenanswers.id);
                                setEditAnswerContent(givenanswers.content);
                              }}
                              className={styles.editIconButton}
                              aria-label="Edit answer"
                              title="Edit answer"
                            >
                              <Pencil size={17} aria-hidden />
                            </button>
                          )}
                          <button
                            type="button"
                            className={styles.deleteIconButton}
                            onClick={() =>
                              handleAnswerDelete(
                                givenanswers.answerId ?? givenanswers.id,
                              )
                            }
                            disabled={deletingAnswerId !== null}
                            aria-label="Delete answer"
                            title="Delete answer"
                          >
                            <Trash2 size={17} aria-hidden />
                          </button>
                        </div>
                        {String(answerDeleteErrorId) ===
                          String(givenanswers.id) &&
                          answerDeleteError && (
                            <p className={styles.deleteError} role="alert">
                              {answerDeleteError}
                            </p>
                          )}
                      </>
                    )}
                  </AnswerCard>
                </div>
              );
            })
          )}
        </div>
        <div>
              {/* Existing question and answers UI */}

              <button className={`${styles.returntoYourQuestion}`} onClick={handleReturnToCreateQuestion}>
                <ArrowLeft size={16} />
                Return to Your Question
              </button>
          </div>
      </section>
      {!isOwnQuestion && (
        <section
          ref={contributeSectionRef}
          className={`${styles.contibute}`}
        >
          <h2 className={`${styles.sectiontitle}`}>Contribute an answer</h2>
          {postError && <p className={`${styles.postError}`}>{postError}</p>}
          {postSuccess && (
            <p className={styles.postSuccess} role="status" aria-live="polite">
              Answer posted successfully.
            </p>
          )}

          <div>
            <MDEditor
              value={answerText}
              onChange={(val) => {
                handleAnswerTextChange(val);
                setFitResult(null);
              }}
              preview="edit"
              height={250}
              commands={[
                commands.bold,
                commands.italic,
                commands.divider,
                commands.code,
                commands.link,
              ]}
              extraCommands={[
                {
                  name: "character-count",
                  keyCommand: "character-count",
                  icon: <p>{answerText.length} characters</p>,
                },
              ]}
              textareaProps={{
                placeholder:
                  "Type your answer here... You can use Markdown to format your code!",
              }}
            />
          </div>
          <div className={styles.answerDraftTools}>
            <p
              className={`${styles.answerDraftStatus} ${
                answerDraftSaveStatus === "error"
                  ? styles.answerDraftStatusError
                  : ""
              }`}
              role={answerDraftSaveStatus === "error" ? "alert" : "status"}
              aria-live="polite"
            >
              {answerDraftSaveStatus === "saving"
                ? "Saving answer draft on this device…"
                : answerDraftSaveStatus === "saved"
                  ? "Answer draft saved on this device."
                  : answerDraftSaveStatus === "error"
                    ? "Your answer draft could not be saved or restored. Copy your text somewhere safe."
                    : "Answer drafts save automatically on this device."}
            </p>
            {answerText.trim() && (
              <button
                type="button"
                className={styles.clearAnswerDraftButton}
                onClick={clearAnswerDraft}
              >
                Clear draft
              </button>
            )}
          </div>
          {fitError && <p className={`${styles.postError}`}></p>}
          <div className={`${styles.fitCheck}`}>
            <button
              type="button"
              onClick={handleFitCheck}
              disabled={!canSubmit || isChecking || isPosting}
              className={`${styles.fitButton}`}
            >
              <Sparkles size={14} />
              {isChecking ? "Checking..." : "Check draft fit"}
            </button>
            <p className={`${styles.fitMessage}`}>
              Relevance only. Not grading correctness. You need at least 20
              characters.
            </p>
          </div>

          {fitResult && (
            <div className={`${styles.fitResponse}`}>
              <p className={`${styles[fitColor]}`}>{fitResult.level}</p>
              <p>{fitResult.note}</p>
            </div>
          )}
          <div className={`${styles.postButtonContainer}`}>
            <button
              type="button"
              onClick={handlePostAnswer}
              disabled={!canSubmit || isPosting || isChecking}
              className={styles.submitAnswerButton}
            >
              {isPosting ? (
                "Posting..."
              ) : (
                <>
                  Post Your Answer
                  <Send size={16} aria-hidden />
                </>
              )}
            </button>
          </div>          
        </section>
        
        
      )}
    </div>
    
  );
}

export default QuestionDetail;