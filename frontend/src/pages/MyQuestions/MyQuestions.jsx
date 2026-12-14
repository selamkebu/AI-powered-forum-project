import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus } from "lucide-react";

// Same service the Dashboard uses
import { questionService } from "../../services/question/question.service.js";
// Shared card, exported from the Dashboard page
import { QuestionCard } from "../Dashboard/Dashboard";
import QuestionListSkeleton from "../../components/QuestionListSkeleton/QuestionListSkeleton.jsx";
import styles from "./MyQuestions.module.css";

export default function MyQuestions() {
  // ---- The three states from the documentation ----
  const [myQuestions, setMyQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [meta, setMeta] = useState(null);
  const [requestAttempt, setRequestAttempt] = useState(0);

  function startRequest() {
    setIsLoading(true);
    setHasError(false);
  }

  function retryRequest() {
    startRequest();
    setRequestAttempt((attempt) => attempt + 1);
  }

  function changePage(nextPage) {
    startRequest();
    setPage(nextPage);
  }

  function changeLimit(event) {
    startRequest();
    setLimit(Number(event.target.value));
    setPage(1);
  }

  // Runs once on mount: GET /api/questions?mine=true
  useEffect(() => {
    let ignore = false; // drops the response if the page unmounts first

    questionService
  .getQuestions({ mine: true, page, limit })
  .then(({ questions, meta: resultMeta }) => {
    if (!ignore) {
      setMyQuestions(Array.isArray(questions) ? questions : []);
      setMeta(resultMeta);
      setHasError(false);
    }
  })
      .catch(() => {
        if (!ignore) {
          setMyQuestions([]);
          setHasError(true);
          setMeta(null);
        }
      })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });

    // Cleanup runs on unmount
    return () => {
      ignore = true;
    };
  }, [page, limit, requestAttempt]);

  // Picks what the list card shows: loading -> error -> empty -> list
  function renderContent() {
    if (isLoading) {
      return (
        <div
          className={styles.loading}
          role="status"
          aria-label="Loading your questions"
          aria-busy="true"
        >
          <QuestionListSkeleton />
        </div>
      );
    }

    if (hasError) {
      return (
        <div
          className={`${styles.messageBox} ${styles.error}`}
          role="alert"
        >
          Failed to fetch questions.
          <div>
            <button
              type="button"
              className={styles.retryButton}
              onClick={retryRequest}
            >
              Retry
            </button>
          </div>
        </div>
      );
    }

    if (myQuestions.length === 0) {
      return (
        <div className={`${styles.messageBox} ${styles.empty}`}>
          <Plus size={28} aria-hidden />
          <h2>No topics yet</h2>
          <p>Questions you create will show up here so you can follow them.</p>
          <Link to="/questions/ask" className={styles.emptyLink}>
            Ask your first question
          </Link>
        </div>
      );
    }

    return (
      <>
        <ul className={styles.questionList}>
          {myQuestions.map((question, index) => (
            <li
              key={question.id ?? question.questionHash ?? index}
              className={styles.questionItem}
            >
              <QuestionCard question={question} />
            </li>
          ))}
        </ul>

        {meta && (
          <div className={styles.pagination}>
            <button
              onClick={() => changePage(page - 1)}
              disabled={!meta.hasPreviousPage}
            >
              Previous
            </button>

            <span>
              Page {meta.page} of {meta.totalPages}
            </span>

            <button
              onClick={() => changePage(page + 1)}
              disabled={!meta.hasNextPage}
            >
              Next
            </button>

            <select value={limit} onChange={changeLimit}>
              <option value={5}>5 per page</option>
              <option value={10}>10 per page</option>
              <option value={20}>20 per page</option>
            </select>
          </div>
        )}
      </>
    );
  }

  return (
    <div className={styles.page}>
      {/* Page header card: visible in every state */}
      <section className={styles.header}>
        <div>
          <p className={styles.eyebrow}>YOUR WORKSPACE</p>
          <h1 className={styles.heading}>Your topics</h1>
          <p className={styles.subtitle}>
            Only questions you created. Open one to read answers or add
            follow-ups. Rows use the same left accent as your threads on Home.
          </p>
        </div>

        <Link to="/questions/ask" className={styles.newButton}>
          <Plus size={16} aria-hidden />
          New question
        </Link>
      </section>

      {/* List card: content depends on the state */}
      <section className={styles.listCard}>{renderContent()}</section>
    </div>
  );
}