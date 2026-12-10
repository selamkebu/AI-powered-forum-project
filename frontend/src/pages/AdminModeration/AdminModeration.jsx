import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { moderationService } from "../../services/moderation/moderation.service.js";
import styles from "./AdminModeration.module.css";

const PAGE_SIZE = 20;

function formatDate(value) {
  return new Date(value).toLocaleString();
}

export default function AdminModeration() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status =
    searchParams.get("status") === "dismissed" ? "dismissed" : "pending";
  const parsedPage = Number(searchParams.get("page") || 1);
  const page =
    Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const [flags, setFlags] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resolvingFlagId, setResolvingFlagId] = useState(null);
  const [confirmingRemoveFlagId, setConfirmingRemoveFlagId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const errorMessage = accessDenied
    ? "You do not have access. Admin access is required."
    : error;

  useEffect(() => {
    let ignore = false;
    moderationService
      .getFlags({ status, page, limit: PAGE_SIZE })
      .then((result) => {
        if (ignore) return;
        setFlags(result.flags);
        setPagination(result);
        setAccessDenied(false);
        setError("");
      })
      .catch((requestError) => {
        if (ignore) return;
        if (requestError.status === 403) {
          setAccessDenied(true);
          setFlags([]);
        } else {
          setError(requestError.message);
        }
      })
      .finally(() => {
        if (!ignore) setIsLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [status, page, refreshKey]);

  function updateFilter(nextStatus) {
    setError("");
    setNotice("");
    setConfirmingRemoveFlagId(null);
    if (nextStatus === status) {
      setIsLoading(true);
      setRefreshKey((key) => key + 1);
      return;
    }
    setIsLoading(true);
    setSearchParams({ status: nextStatus });
  }

  function changePage(nextPage) {
    setIsLoading(true);
    setError("");
    setConfirmingRemoveFlagId(null);
    const params = new URLSearchParams(searchParams);
    if (status === "dismissed") params.set("status", status);
    else params.delete("status");
    if (nextPage > 1) params.set("page", String(nextPage));
    else params.delete("page");
    setSearchParams(params);
  }

  function refreshFlags() {
    setIsLoading(true);
    setError("");
    setNotice("");
    setConfirmingRemoveFlagId(null);
    setRefreshKey((key) => key + 1);
  }

  async function handleResolve(flag, action) {
    setResolvingFlagId(flag.flagId);
    setConfirmingRemoveFlagId(null);
    setError("");
    setNotice("");
    try {
      await moderationService.resolveFlag(flag.flagId, action);
      setFlags((current) =>
        current.filter((item) => item.flagId !== flag.flagId),
      );
      setNotice(
        action === "dismiss"
          ? "Flag dismissed."
          : flag.targetType === "answer"
            ? "Flagged answer removed successfully."
            : "Flagged question removed successfully.",
      );
    } catch (requestError) {
      if (requestError.status === 403) {
        setAccessDenied(true);
      } else {
        setError(requestError.message);
      }
    } finally {
      setResolvingFlagId(null);
    }
  }

  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <div>
          <p className={styles.eyebrow}>Admin tools</p>
          <h1 className={styles.title}>Moderation queue</h1>
          <p className={styles.description}>
            Review content flagged for heavy downvoting. Content is only removed
            after an admin confirms the action.
          </p>
        </div>
      </header>

      <div className={styles.listCard}>
        <nav className={styles.filters} aria-label="Filter moderation flags">
          <button
            type="button"
            className={`${styles.filter} ${
              status === "pending" ? styles.filterActive : ""
            }`}
            onClick={() => updateFilter("pending")}
            aria-current={status === "pending" ? "true" : undefined}
          >
            Pending
          </button>
          <button
            type="button"
            className={`${styles.filter} ${
              status === "dismissed" ? styles.filterActive : ""
            }`}
            onClick={() => updateFilter("dismissed")}
            aria-current={status === "dismissed" ? "true" : undefined}
          >
            Dismissed
          </button>
          <button
            type="button"
            className={styles.refreshButton}
            onClick={refreshFlags}
            disabled={isLoading}
            aria-label="Refresh moderation flags"
            title="Refresh moderation flags"
          >
            <RefreshCw
              size={16}
              className={isLoading ? styles.refreshIconSpinning : undefined}
              aria-hidden
            />
          </button>
        </nav>

        {errorMessage ? (
          <div className={styles.errorStateWrapper}>
            <p className={styles.errorState} role="alert">
              {errorMessage}
            </p>
          </div>
        ) : notice ? (
          <p className={styles.notice} role="status">
            {notice}
          </p>
        ) : null}
        {!errorMessage && isLoading ? (
          <p className={styles.state} role="status">
            Loading flags…
          </p>
        ) : !errorMessage && flags.length === 0 ? (
          <div className={styles.state}>
            <p>No {status} flags on this page.</p>
            {status === "pending" && (
              <button
                type="button"
                className={styles.viewDismissedButton}
                onClick={() => updateFilter("dismissed")}
              >
                View dismissed flags
              </button>
            )}
          </div>
        ) : !errorMessage ? (
          <div className={styles.flagList}>
            {flags.map((flag) => (
              <article className={styles.flag} key={flag.flagId}>
                <div className={styles.flagHeader}>
                  <div>
                    <span className={styles.typeBadge}>
                      Flagged {flag.targetType}
                    </span>
                    <h2 className={styles.flagTitle}>
                      {flag.targetType === "answer"
                        ? `Answer to: ${flag.title}`
                        : flag.title}
                    </h2>
                  </div>
                  <span className={styles.score}>
                    Score {flag.currentScore}{" "}
                    <span className={styles.scoreAtFlag}>
                      (flagged at {flag.scoreAtFlag})
                    </span>
                  </span>
                </div>
                <p className={styles.content}>{flag.content}</p>
                <div className={styles.metadata}>
                  <span>By {flag.authorName}</span>
                  <span>{formatDate(flag.createdAt)}</span>
                  {flag.targetType === "question" && (
                    <span>{flag.answerCount} answers will be removed</span>
                  )}
                  {flag.targetType === "answer" && (
                    <span>
                      <Link to={`/question/${flag.questionHash}`}>
                        View question
                      </Link>
                    </span>
                  )}
                </div>
                {status === "pending" && (
                  <div className={styles.actions}>
                    <button
                      type="button"
                      className={styles.dismissButton}
                      onClick={() => handleResolve(flag, "dismiss")}
                      disabled={resolvingFlagId === flag.flagId}
                    >
                      Dismiss
                    </button>
                    <button
                      type="button"
                      className={styles.removeButton}
                      onClick={() => {
                        setError("");
                        setNotice("");
                        setConfirmingRemoveFlagId(flag.flagId);
                      }}
                      disabled={resolvingFlagId === flag.flagId}
                    >
                      {resolvingFlagId === flag.flagId
                        ? "Resolving…"
                        : "Remove"}
                    </button>
                  </div>
                )}
                {confirmingRemoveFlagId === flag.flagId && (
                  <div
                    className={styles.removeConfirmation}
                    role="alertdialog"
                    aria-labelledby={`remove-confirmation-${flag.flagId}`}
                  >
                    <p id={`remove-confirmation-${flag.flagId}`}>
                      This will permanently delete{" "}
                      {flag.targetType === "answer"
                        ? "this answer and its votes"
                        : `this question and its ${flag.answerCount} answers`}
                      . This action cannot be undone.
                    </p>
                    <div className={styles.removeConfirmationActions}>
                      <button
                        type="button"
                        className={styles.confirmRemoveButton}
                        onClick={() => handleResolve(flag, "remove")}
                        disabled={resolvingFlagId === flag.flagId}
                      >
                        {resolvingFlagId === flag.flagId
                          ? "Removing..."
                          : "Remove"}
                      </button>
                      <button
                        type="button"
                        className={styles.cancelRemoveButton}
                        onClick={() => setConfirmingRemoveFlagId(null)}
                        disabled={resolvingFlagId === flag.flagId}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        ) : null}

        {!errorMessage && (
          <div className={styles.pagination}>
            <button
              type="button"
              onClick={() => changePage(page - 1)}
              disabled={!pagination.hasPreviousPage || isLoading}
            >
              Previous
            </button>
            <span>Page {page}</span>
            <button
              type="button"
              onClick={() => changePage(page + 1)}
              disabled={!pagination.hasNextPage || isLoading}
            >
              Next
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
