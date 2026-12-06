import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getUserBookmarks } from "../../services/bookmark/bookmark.service.js";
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

  if (isLoading) return <p>Loading saved questions...</p>;
  if (error) return <p style={{ color: "red" }}>{error}</p>;

  return (
    <div className={styles.container}>
      <h1>Saved Questions</h1>
      <p style={{ color: "gray", marginBottom: "20px" }}>
        Questions you have bookmarked for later.
      </p>

      {bookmarks.length === 0 ? (
        <div style={{ textAlign: "center", marginTop: "50px" }}>
          <p>You haven't saved any questions yet.</p>
          <Link to="/dashboard" style={{ color: "#ff9800" }}>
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
