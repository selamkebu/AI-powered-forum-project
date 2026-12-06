import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import MDEditor, { commands } from "@uiw/react-md-editor";
import {
  ArrowLeft,
  MessageSquare,
  RefreshCw,
  Share2,
  Sparkles,
  Bookmark,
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
  questionService,
} from "../../services/question/question.service.js";
import {
  assessAnswerFit,
  postAnswer,
  updateAnswer,
  voteOnAnswer,
} from "../../services/answer/answer.service.js";
import {
  toggleBookmark,
  getUserBookmarks,
} from "../../services/bookmark/bookmark.service.js";

import { useAuth } from "../../contexts/AuthContext";
import styles from "./QuestionDetail.module.css";

function AnswerCard({ answer, onVoteChange }) {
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
    </div>
  );
}

function fullName(author) {
  return `${author?.firstName ?? ""} ${author?.lastName ?? ""}`.trim();
}

function formatDate(date) {
  return new Date(date).toLocaleDateString();
}

function QuestionDetail() {
  let { questionHash } = useParams();
  let navigate = useNavigate();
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
  let [answerText, setAnswerText] = useState("");
  let [isPosting, setIsPosting] = useState(false);
  let [postError, setPostError] = useState("");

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

  // --- EDIT ANSWER STATE ---
  let [editingAnswerId, setEditingAnswerId] = useState(null);
  let [editAnswerContent, setEditAnswerContent] = useState("");
  let [answerError, setAnswerError] = useState("");

  // --- BOOKMARK STATE ---
  let [isBookmarked, setIsBookmarked] = useState(false);
  let [isBookmarkLoading, setIsBookmarkLoading] = useState(false);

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

  let { user: currentUser, isAuthenticated } = useAuth();

  let isOwnQuestion = question?.author.id === currentUser?.id;
  let isAdmin = currentUser?.role === "admin";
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

  // on click of the post button the answer will be posted as an answer
  async function handlePostAnswer() {
    setIsPosting(true);
    try {
      const newAnswer = await postAnswer(question.id, answerText);
      setAnswers((prev) => [...prev, newAnswer]);
      setAnswerText("");
      setFitResult(null);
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
      await updateQuestion(questionHash, editTitle, editContent);
      setQuestion((prev) => ({
        ...prev,
        title: editTitle,
        content: editContent,
      }));
      setIsEditingQuestion(false);
      alert("Question updated successfully!");
    } catch (err) {
      setQuestionError(err.message);
    }
  }

  // --- EDIT ANSWER HANDLER ---
  async function handleAnswerSave(answerId) {
    setAnswerError("");
    try {
      await updateAnswer(answerId, editAnswerContent);
      setAnswers((prev) =>
        prev.map((ans) =>
          ans.id === answerId ? { ...ans, content: editAnswerContent } : ans,
        ),
      );
      setEditingAnswerId(null);
      alert("Answer updated successfully!");
    } catch (err) {
      setAnswerError(err.message);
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

  if (isLoading)
    return <p className={`${styles.isloading}`}>Loading question details...</p>;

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
              <textarea
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px",
                  minHeight: "150px",
                  marginBottom: "10px",
                  borderRadius: "5px",
                  border: "1px solid #ccc",
                }}
              />
              {questionError && <p style={{ color: "red" }}>{questionError}</p>}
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
              {voteError && (
                <p className={`${styles.voteError}`} role="alert">
                  {voteError}
                </p>
              )}
              {canEditQuestion && (
                <button
                  onClick={() => {
                    setIsEditingQuestion(true);
                    setEditTitle(question.title);
                    setEditContent(question.content);
                  }}
                  className={`${styles.fitButton}`}
                  style={{ marginTop: "15px" }}
                >
                  Edit Question
                </button>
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
            <div className={`${styles.share}`}>
              <button type="button">
                {" "}
                <Share2 size={16} />
                Share
              </button>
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

            <button className={`${styles.comments}`}>
              <MessageSquare size={16} />
              {answers.length} Answers
            </button>
          </div>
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
              <MessageSquare size={25} />
              <p>Be the first to help!</p>
              <p>
                This question is waiting for an expert like you. Share your
                knowledge and earn reputation points.
              </p>
            </div>
          ) : (
            answers.map((givenanswers) => {
              let canEditAnswer =
                givenanswers.author.id === currentUser.id || isAdmin;

              return (
                <div key={givenanswers.id}>
                  <AnswerCard
                    answer={givenanswers}
                    onVoteChange={() => setAnswerRankingIsStale(true)}
                  />
                  {editingAnswerId === givenanswers.id ? (
                    <div>
                      <textarea
                        value={editAnswerContent}
                        onChange={(e) => setEditAnswerContent(e.target.value)}
                        style={{
                          width: "100%",
                          minHeight: "120px",
                          padding: "10px",
                          marginTop: "10px",
                          borderRadius: "5px",
                          border: "1px solid #ccc",
                        }}
                      />
                      {answerError && (
                        <p style={{ color: "red" }}>{answerError}</p>
                      )}
                      <div style={{ marginTop: "10px" }}>
                        <button
                          onClick={() => handleAnswerSave(givenanswers.id)}
                          className={`${styles.postButton}`}
                          style={{ marginRight: "10px" }}
                        >
                          Save
                        </button>
                        <button
                          onClick={() => setEditingAnswerId(null)}
                          className={`${styles.fitButton}`}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    canEditAnswer && (
                      <button
                        onClick={() => {
                          setEditingAnswerId(givenanswers.id);
                          setEditAnswerContent(givenanswers.content);
                        }}
                        className={`${styles.fitButton}`}
                        style={{ marginTop: "15px" }}
                      >
                        Edit Answer
                      </button>
                    )
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
      {!isOwnQuestion && (
        <section className={`${styles.contibute}`}>
          <h2 className={`${styles.sectiontitle}`}>Contribute an answer</h2>
          {postError && <p className={`${styles.postError}`}>{postError}</p>}

          <div data-color-mode="light">
            <MDEditor
              value={answerText}
              onChange={(val) => {
                setAnswerText(val);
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
              className={`${styles.postButton}`}
            >
              {isPosting ? "Posting..." : "Post Your Answer"}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}

export default QuestionDetail;