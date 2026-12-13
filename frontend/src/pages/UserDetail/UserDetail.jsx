import { getUserDetail } from "../../services/user/user.service";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Avatar from "react-avatar";
import { authService } from "../../services/auth/auth.service.js";
import styles from "./UserDetail.module.css";

let fullName = (user) => {
  return `${user?.firstName} ${user?.lastName}`;
};

let formatDate = (date) => new Date(date).toLocaleDateString();

let formatMonthYear = (date) =>
  new Date(date).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

function UserDetail() {
  let { userId } = useParams();
  let navigate = useNavigate();
  let currentUser = authService.getStoredUser();

  let [detail, setDetail] = useState(null);
  let [isLoading, setIsLoading] = useState(true);
  let [error, setError] = useState(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      setError("");
      try {
        let data = await getUserDetail(userId);
        setDetail(data);
      } catch (err) {
        setError("Failed to load user detail.");
      } finally {
        setIsLoading(false);
      }
    }
    load();
  }, [userId]);

  if (isLoading) return <p className={styles.isLoading}>Loading profile...</p>;

  if (error) {
    return (
      <div className={styles.error}>
        <p className={styles.errorText}>{error}</p>
        <button
          type="button"
          className={styles.errorButton}
          onClick={() => navigate("/dashboard")}
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  let { user, stats, recentQuestions, recentAnswers } = detail || {};
  let isOwnProfile = user.id === currentUser?.id;
  return (
    <div>
      <Link to="/dashboard" className={styles.backToFeed}>
        <ArrowLeft size={16} />
        Back to feed
      </Link>

      <section className={styles.topWrapper}>
        <div>
          <Avatar name={fullName(user)} size="88" round />
        </div>
        <div className={styles.credentials}>
          <h1 className={styles.name}>
            {fullName(user)}
            {isOwnProfile && (
              <span className={styles.youBadge}>This is you</span>
            )}
          </h1>

          <div>
            <p className={styles.date}>
              Member since {formatMonthYear(user?.joinedAt)}
            </p>
            <p className={styles.date}>
              {stats?.lastActiveAt
                ? `Last active ${formatDate(stats?.lastActiveAt)}`
                : "No activity yet"}
            </p>
          </div>
        </div>
      </section>
      <section className={styles.stats}>
        <div className={styles.statsCard}>
          <p className={styles.statsNumber}>{stats?.questionCount}</p>
          <p className={styles.statsDescription}>Questions asked</p>
        </div>
        <div className={styles.statsCard}>
          <p className={styles.statsNumber}>{stats?.answerCount}</p>
          <p className={styles.statsDescription}>Answers given</p>
        </div>
        <div className={styles.statsCard}>
          <p className={styles.statsNumber}>{stats?.answersReceived}</p>
          <p className={styles.statsDescription}>Answers Received</p>
        </div>
      </section>
      <section className={styles.recent}>
        <div>
          <h2>Recent questions</h2>
          {recentQuestions.length === 0 ? (
            <p className={styles.empty}>No questions yet.</p>
          ) : (
            recentQuestions.map((question) => (
              <div key={question.id} className={styles.recentCard}>
                <Link to={`/question/${question.questionHash}`}>
                  {question.title}
                </Link>
                <p className={styles.date}>{formatDate(question.createdAt)}</p>
              </div>
            ))
          )}
        </div>
        <div>
          <h2>Recent answers</h2>
          {recentAnswers.length === 0 ? (
            <p className={styles.empty}>No answers yet.</p>
          ) : (
            recentAnswers.map((answer) => (
              <div key={answer.id} className={styles.recentCard}>
                <p className={styles.preview}>{answer.content}</p>
                <p className={styles.date}>
                  on{" "}
                  <Link to={`/question/${answer.question.questionHash}`}>
                    {answer.question.title}
                  </Link>{" "}
                  · {formatDate(answer.createdAt)}
                </p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}

export default UserDetail;
