import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bookmark, BookmarkPlus } from "lucide-react";
import { getUserBookmarks } from "../../services/bookmark/bookmark.service.js";
import QuestionListSkeleton from "../../components/QuestionListSkeleton/QuestionListSkeleton.jsx";
import styles from "./SavedQuestions.module.css";

function SavedQuestions() {
  const [bookmarks, setBookmarks] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function fetchBookmarks() {
      try {
        const data = await getUserBookmarks();
        setBookmarks(data);
      } catch (err) {
        setError("Failed to load your saved questions.");
      } finally {
        setIsLoading(false);
      }
    }
    fetchBookmarks();
  }, []);

  if (isLoading) {
    return (
      <div
        className={styles.loading}
        role="status"
        aria-label="Loading saved questions"
        aria-busy="true"
      >
        <QuestionListSkeleton count={3} />
      </div>
    );
  }
  if (error) return <p className={styles.error} role="alert">{error}</p>;

  return (
    <div className={styles.container}>
      <h1>Saved Questions</h1>
      <p className={styles.description}>
        Questions you have bookmarked for later.
      </p>

      {bookmarks.length === 0 ? (
        <div className={styles.emptyState}>
          <BookmarkPlus size={30} aria-hidden />
          <h2>Save a question for later</h2>
          <p>Questions you bookmark will be collected here.</p>
          <Link to="/dashboard" className={styles.browseLink}>
            <Bookmark size={16} aria-hidden />
            Browse questions
          </Link>
        </div>
      ) : (
        <div className={styles.list}>
          {bookmarks.map((q) => (
            <div key={q.id} className={styles.card}>
              <Link to={`/question/${q.questionHash}`} className={styles.link}>
                <h3>{q.title}</h3>
                <p className={styles.preview}>
                  {q.content.substring(0, 150)}...
                </p>
                <div className={styles.meta}>
                  <span>
                    By {q.author.firstName} {q.author.lastName}
                  </span>
                  <span>
                    Saved on {new Date(q.bookmarkedAt).toLocaleDateString()}
                  </span>
                </div>
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default SavedQuestions;
