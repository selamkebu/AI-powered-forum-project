/**
 * Dashboard: default home after login; question list, quick actions, URL-driven search.
 * Data: `questionService` (keyword `q`, semantic `semantic`, or full list).
 * The Navbar owns the search box and writes `?q=` / `?semantic=`; this page only reads them.
 */

import { useEffect, useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  BookOpen,
  Library,
  MessageSquare,
  MessageSquarePlus,
  RefreshCw,
  SearchX,
  SquarePen,
} from "lucide-react";
import {
  FaRegThumbsUp,
  FaThumbsUp,
  FaRegThumbsDown,
  FaThumbsDown,
} from "react-icons/fa";
import { useAuth } from "../../contexts/AuthContext";
import { questionService } from "../../services/question/question.service.js";
import { isAuthoredByUser, timeAgo } from "../../lib/utils.js";
import QuestionListSkeleton from "../../components/QuestionListSkeleton/QuestionListSkeleton.jsx";
import styles from "./Dashboard.module.css";

/** Backend rejects semantic queries shorter than this. */
const SEMANTIC_MIN_LENGTH = 5;
const SEMANTIC_RESULT_LIMIT = 20;

const QUICK_ACTIONS = [
  {
    icon: SquarePen,
    title: "New question",
    text: "Share context, errors, and what you already tried",
    to: "/questions/ask",
  },
  {
    icon: Library,
    title: "Your topics",
    text: "Filtered list of threads you authored",
    to: "/my-questions",
  },
  {
    icon: BookOpen,
    title: "Knowledge base",
    text: "Course library, uploads, and retrieval-backed context for threads",
    to: "/rag-documents",
  },
];

/* getInitials builds "AB" from the author's names,*/
function getInitials(author) {
  const first = author?.firstName?.trim()?.[0] ?? "";
  const last = author?.lastName?.trim()?.[0] ?? "";
  return (first + last).toUpperCase() || "?";
}

/**
 * Turns an author's ID into a colour, so the same person always gets the same avatar colour.
 */
function getAvatarColor(authorId) {
  const seed = Number(authorId) || 0;
  return `hsl(${(seed * 47) % 360} 75% 80%)`;
}

/**
 * One row of the discussion feed.
 * Exported so other pages (e.g. MyQuestions) can reuse the exact same card.
 * It reads the logged-in user itself, so callers only pass the question.
 */
export function QuestionCard({
  question,
  showMatchScore = false,
  onVoteChange,
}) {
  const { user, isAuthenticated } = useAuth();
  /**
   * useNavigate is a hook from react-router-dom. 
   * Calling it returns a function(navigate). When you call that function with a path, the router switches to that page:
   */
  const navigate = useNavigate();
  /**
   * if voteUpdate belongs to this exact question object, it uses the server's numbers.
   *  Otherwise it falls back to the counts on the question prop.
   * When the parent refetches, the new objects don't match, so fresh server data wins automatically.
   * This avoids a useEffect to sync state.
   */
  const [voteUpdate, setVoteUpdate] = useState(null);
  const voteState =
    voteUpdate?.question === question
      ? voteUpdate.state
      : {
          upvotes: Number(question.upvotes) || 0,
          downvotes: Number(question.downvotes) || 0,
          userVote: Number(question.userVote) || 0,
        };
  const [isVoting, setIsVoting] = useState(false);
  const [voteError, setVoteError] = useState("");

  // Is this thread written by the logged-in user? (drives accent, badge, "You")
  const mine = isAuthoredByUser(question, user);
  const answerCount = Number(question.answerCount) || 0;
  const authorName = mine
    ? "You"
    : `${question.author?.firstName ?? ""} ${question.author?.lastName ?? ""}`.trim() ||
      "Unknown";

  const handleVote = async (event, value) => {
    //stop the click from triggering the card's Link navigation.
    event.preventDefault();
    event.stopPropagation();
    setVoteError("");

    if (!isAuthenticated) {
      navigate("/auth");
      return;
    }
    if (mine) return;

    setIsVoting(true);
    try {
      const result = await questionService.voteOnQuestion(
        question.questionHash,
        value,
      );
      setVoteUpdate({
        question,
        state: {
          upvotes: result.upvotes,
          downvotes: result.downvotes,
          userVote: result.userVote,
        },
      });
      onVoteChange?.();
    } catch (error) {
      setVoteError(error.message || "Failed to record vote.");
    } finally {
      setIsVoting(false);
    }
  };

  return (
    // Whole card is a Link => navigates to the detail route from App.jsx
    <Link
      to={`/question/${question.questionHash}`}
      className={`${styles.dashboard__card} ${
        mine ? styles["dashboard__card--mine"] : ""
      }`}
    >
      <div
        className={`${styles.dashboard__avatar} ${
          mine ? styles["dashboard__avatar--mine"] : ""
        }`}
        style={{ backgroundColor: getAvatarColor(question.author?.id) }}
        aria-hidden
      >
        {getInitials(question.author)}
      </div>

      <div className={styles.dashboard__cardBody}>
        <div className={styles.dashboard__cardTop}>
          <h3 className={styles.dashboard__cardTitle}>{question.title}</h3>
          {mine && <span className={styles.dashboard__yoursBadge}>Yours</span>}
          {showMatchScore && typeof question.score === "number" && (
            <span className={styles.dashboard__scoreBadge}>
              {Math.round(question.score * 100)}% match
            </span>
          )}
        </div>

        {question.content && (
          <p className={styles.dashboard__cardExcerpt}>{question.content}</p>
        )}

        <div className={styles.dashboard__cardMeta}>
          <span className={styles.dashboard__metaItem}>
            <MessageSquare size={12} aria-hidden />
            {answerCount} {answerCount === 1 ? "reply" : "replies"}
          </span>
          <span className={styles.dashboard__metaItem}>
            {timeAgo(question.createdAt)} by {authorName}
          </span>
        </div>
        <div className={styles.dashboard__voteRow}>
          <button
            type="button"
            className={`${styles.dashboard__voteButton} ${
              voteState.userVote === 1
                ? styles["dashboard__voteButton--active"]
                : ""
            }`}
            onClick={(event) => handleVote(event, 1)}
            disabled={isVoting || mine}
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
            className={`${styles.dashboard__voteButton} ${
              voteState.userVote === -1
                ? styles["dashboard__voteButton--active"]
                : ""
            }`}
            onClick={(event) => handleVote(event, -1)}
            disabled={isVoting || mine}
            aria-label="Downvote question"
          >
            {voteState.userVote === -1 ? (
              <FaThumbsDown aria-hidden />
            ) : (
              <FaRegThumbsDown aria-hidden />
            )}
            <span>{voteState.downvotes}</span>
          </button>
          {voteError && (
            <span className={styles.dashboard__voteError} role="alert">
              {voteError}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const deleteSuccess = location.state?.deleteSuccess;

  // STEP 1: The Navbar writes ?q=, ?semantic= and ?sort=. This page only reads them..
  const keyword = searchParams.get("q")?.trim() ?? "";
  const semanticQuery = searchParams.get("semantic")?.trim() ?? "";
  const sortBy = searchParams.get("sort") === "popular" ? "popular" : "recent";
  const searchKey = JSON.stringify([keyword, semanticQuery]);
  const isSemantic = semanticQuery !== "";
  const queryTooShort =
    isSemantic && semanticQuery.length < SEMANTIC_MIN_LENGTH;

  // STEP 2: page state (questions, isLoading, error flag).
  const [questions, setQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [pagination, setPagination] = useState(() => ({
    searchKey,
    page: 1,
  }));
  if (pagination.searchKey !== searchKey) {
    setPagination({ searchKey, page: 1 });
  }
  const page = pagination.page;
  const [limit, setLimit] = useState(10);
  const [meta, setMeta] = useState(null);
  const [rankingRefreshKey, setRankingRefreshKey] = useState(0);
  const [isRefreshingRanking, setIsRefreshingRanking] = useState(false);
  const [rankingRefreshError, setRankingRefreshError] = useState("");
  const [rankingIsStale, setRankingIsStale] = useState(false);
  const isRankingRefreshRef = useRef(false);
  const rankingRevisionRef = useRef(0);

  // STEP 3: fetch on mount and whenever the URL search or sort changes.
  useEffect(() => {
    // Too-short semantic queries never hit the API (it would answer 400).
    if (queryTooShort) return undefined;

    let ignore = false; // drops stale responses (fast typing, StrictMode double run)
    const isRankingRefresh = isRankingRefreshRef.current;
    const requestRankingRevision = rankingRevisionRef.current;
    isRankingRefreshRef.current = false;
    if (!isRankingRefresh) {
      setIsLoading(true);
      setHasError(false);
    }

    const request = isSemantic
      ? questionService.searchQuestionsSemantic(semanticQuery, {
          k: SEMANTIC_RESULT_LIMIT,
        })
      : questionService.getQuestions({ search: keyword, page, limit, sortBy });
    request
      .then(({ questions: result, meta: resultMeta }) => {
        if (!ignore) {
          setQuestions(result);
          setMeta(isSemantic ? null : resultMeta);
          setHasError(false);
          if (rankingRevisionRef.current === requestRankingRevision) {
            setRankingIsStale(false);
          }
        }
      })
      .catch((error) => {
        if (!ignore) {
          if (isRankingRefresh) {
            setRankingRefreshError(
              error.message || "Could not refresh the ranking.",
            );
          } else {
            setQuestions([]);
            setHasError(true);
            setMeta(null);
          }
        }
      })
      .finally(() => {
        if (!ignore) {
          setIsLoading(false);
          setIsRefreshingRanking(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [
    keyword,
    semanticQuery,
    isSemantic,
    queryTooShort,
    page,
    limit,
    sortBy,
    rankingRefreshKey,
  ]);

  const firstName = user?.firstName?.trim();
  const welcomeLine = firstName
    ? `Good to see you, ${firstName}.`
    : "Welcome to the forum.";

  const visibleQuestions = queryTooShort ? [] : questions;
  const showLoading = isLoading && !queryTooShort;

  // STEP 4: stats are computed from the list on screen (no extra API call).
  const stats = {
    questions: visibleQuestions.length,
    replies: visibleQuestions.reduce(
      (sum, q) => sum + (Number(q.answerCount) || 0),
      0,
    ),
    unanswered: visibleQuestions.filter((q) => !Number(q.answerCount)).length,
    yours: visibleQuestions.filter((q) => isAuthoredByUser(q, user)).length,
  };

  // True whenever ?q= or ?semantic= is in the URL. Hides the hero section.
  const isSearching = isSemantic || keyword !== "";
  const searchLabel = isSemantic ? semanticQuery : keyword;
  const badgeText = isSemantic
    ? "AI matches"
    : keyword
      ? "Search results"
      : sortBy === "popular"
        ? "Popular questions"
        : "Newest threads";
  const feedSubtitle = isSemantic
    ? `AI similarity results for “${semanticQuery}”`
    : keyword
      ? `Keyword results for “${keyword}”`
      : "Your threads use a slim left accent in this list.";

  // STEP 5: pick ONE feed state, in the order of your flowchart.
  const renderFeedBody = () => {
    if (queryTooShort) {
      return (
        <div className={styles.dashboard__state}>
          <p className={styles.dashboard__notice}>
            Type at least {SEMANTIC_MIN_LENGTH} characters to run an AI search.
          </p>
        </div>
      );
    }

    if (showLoading) {
      return (
        <div
          className={styles.dashboard__loading}
          role="status"
          aria-label="Loading questions"
          aria-busy="true"
        >
          <QuestionListSkeleton />
        </div>
      );
    }

    if (hasError) {
      return (
        <div className={styles.dashboard__state}>
          <p className={styles.dashboard__error} role="alert">
            Failed to load questions.
          </p>
        </div>
      );
    }

    if (visibleQuestions.length === 0) {
      return (
        <div className={styles.dashboard__emptyState}>
          {isSearching ? (
            <SearchX size={28} aria-hidden />
          ) : (
            <MessageSquarePlus size={28} aria-hidden />
          )}
          <h3>
            {isSearching
              ? `No questions found for “${searchLabel}”.`
              : "Start the conversation"}
          </h3>
          <p>
            {isSearching
              ? "Try a different search or return to the full discussion feed."
              : "There are no questions here yet. Share what you are learning with the community."}
          </p>
          <Link
            to={isSearching ? "/dashboard" : "/questions/ask"}
            className={styles.dashboard__emptyAction}
          >
            {isSearching ? "Clear search" : "Ask the first question"}
          </Link>
        </div>
      );
    }

    // Each row uses the shared, exported QuestionCard
    return (
      <>
        <ul className={styles.dashboard__list}>
          {visibleQuestions.map((question) => (
            <li key={question.id}>
              <QuestionCard
                question={question}
                showMatchScore={isSemantic}
                onVoteChange={() => {
                  rankingRevisionRef.current += 1;
                  setRankingIsStale(true);
                }}
              />
            </li>
          ))}
        </ul>

        {!isSemantic && meta && (
          <div className={styles.pagination}>
            <button
              onClick={() => setPagination({ searchKey, page: page - 1 })}
              disabled={!meta.hasPreviousPage}
            >
              Previous
            </button>

            <span>
              Page {meta.page} of {meta.totalPages}
            </span>

            <button
              onClick={() => setPagination({ searchKey, page: page + 1 })}
              disabled={!meta.hasNextPage}
            >
              Next
            </button>

            <select
              value={limit}
              onChange={(e) => {
                setLimit(Number(e.target.value));
                setPagination({ searchKey, page: 1 });
              }}
            >
              <option value={5}>5 per page</option>
              <option value={10}>10 per page</option>
              <option value={20}>20 per page</option>
            </select>
          </div>
        )}
      </>
    );
  };
  return (
    <div className={styles.dashboard}>
      {deleteSuccess && (
        <p className={styles.dashboard__success} role="status">
          {deleteSuccess}
        </p>
      )}

      {/* Welcome + quick actions + stats (hidden while a search is active) */}
      {!isSearching && (
        <section className={styles.dashboard__hero}>
          <p className={styles.dashboard__eyebrow}>Forum home</p>
          <h1 className={styles.dashboard__title}>{welcomeLine}</h1>
          <p className={styles.dashboard__intro}>
            Start a topic, revisit your own threads, or skim the live feed.
            Search above works from any page once you are back on Home.
          </p>

          <div className={styles.dashboard__actions}>
            {QUICK_ACTIONS.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className={styles.dashboard__action}
              >
                <span className={styles.dashboard__actionIcon} aria-hidden>
                  <action.icon size={18} />
                </span>
                <span>
                  <span className={styles.dashboard__actionTitle}>
                    {action.title}
                  </span>
                  <span className={styles.dashboard__actionText}>
                    {action.text}
                  </span>
                </span>
              </Link>
            ))}
          </div>

          {showLoading ? (
            <p className={styles.dashboard__snapshot}>
              Loading snapshot for the list below…
            </p>
          ) : (
            !hasError && (
              <div className={styles.dashboard__statsWrap}>
                <p className={styles.dashboard__statsNote}>
                  Figures below describe the questions on the current page.
                </p>
                <div className={styles.dashboard__stats}>
                  {[
                    ["Questions", stats.questions],
                    ["Replies", stats.replies],
                    ["Unanswered", stats.unanswered],
                    ["Yours", stats.yours],
                  ].map(([label, value]) => (
                    <div key={label} className={styles.dashboard__stat}>
                      <span className={styles.dashboard__statLabel}>
                        {label}
                      </span>
                      <span className={styles.dashboard__statValue}>
                        {value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Discussion feed */}
      <section className={styles.dashboard__feed}>
        <header className={styles.dashboard__feedHeader}>
          <div>
            <h2 className={styles.dashboard__feedTitle}>Discussion feed</h2>
            <p className={styles.dashboard__feedSubtitle}>
              {feedSubtitle}
              {isSearching && (
                <>
                  {" · "}
                  <Link to="/dashboard" className={styles.dashboard__clear}>
                    Clear search
                  </Link>
                </>
              )}
            </p>
          </div>
          <span className={styles.dashboard__badge}>{badgeText}</span>
        </header>

        {!isSemantic && (
          <nav className={styles.dashboard__sort} aria-label="Sort questions">
            <button
              type="button"
              className={`${styles.dashboard__sortLink} ${
                sortBy === "recent" ? styles["dashboard__sortLink--active"] : ""
              }`}
              onClick={() => {
                setRankingRefreshError("");
                setSearchParams((current) => {
                  const next = new URLSearchParams(current);
                  next.delete("sort");
                  return next;
                });
                setPagination({ searchKey, page: 1 });
              }}
              aria-current={sortBy === "recent" ? "true" : undefined}
            >
              Recent questions
            </button>
            <button
              type="button"
              className={`${styles.dashboard__sortLink} ${
                sortBy === "popular"
                  ? styles["dashboard__sortLink--active"]
                  : ""
              }`}
              onClick={() => {
                setRankingRefreshError("");
                setSearchParams((current) => {
                  const next = new URLSearchParams(current);
                  next.set("sort", "popular");
                  return next;
                });
                setPagination({ searchKey, page: 1 });
              }}
              aria-current={sortBy === "popular" ? "true" : undefined}
            >
              Popular questions
            </button>
            {sortBy === "popular" && rankingIsStale && (
              <>
                <button
                  type="button"
                  className={styles.dashboard__refreshRanking}
                  onClick={() => {
                    setRankingRefreshError("");
                    isRankingRefreshRef.current = true;
                    setIsRefreshingRanking(true);
                    setRankingRefreshKey((key) => key + 1);
                  }}
                  disabled={isLoading || isRefreshingRanking}
                  aria-label="Refresh popular ranking"
                  title="Refresh popular ranking"
                >
                  <RefreshCw
                    size={16}
                    className={
                      isRefreshingRanking
                        ? styles.dashboard__refreshIconSpinning
                        : undefined
                    }
                    aria-hidden
                  />
                </button>
                {rankingRefreshError && (
                  <span className={styles.dashboard__refreshError} role="alert">
                    {rankingRefreshError}
                  </span>
                )}
              </>
            )}
          </nav>
        )}

        {renderFeedBody()}
      </section>
    </div>
  );
}
