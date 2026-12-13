import { getUserDetail } from "../../services/user/user.service.js";
import { useState } from "react";
import { Link } from "react-router-dom";
import * as HoverCard from "@radix-ui/react-hover-card";
import Avatar from "react-avatar";
import styles from "./UserHoverCard.module.css";

const profileCache = new Map();

const loadProfile = (userId) => {
  const key = String(userId);

  if (!profileCache.has(key)) {
    const request = getUserDetail(userId).catch((error) => {
      profileCache.delete(key);
      throw error;
    });
    profileCache.set(key, request);
  }

  return profileCache.get(key);
};
const formatMonthYear = (date) =>
  new Date(date).toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });

function UserHoverCard({ userId, name }) {
  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState("idle");

  const handleOpenChange = async (isOpen) => {
    if (!isOpen || status === "loading" || status === "ready") return;

    setStatus("loading");
    try {
      setProfile(await loadProfile(userId));
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  };

  return (
    <HoverCard.Root
      openDelay={300}
      closeDelay={150}
      onOpenChange={handleOpenChange}
    >
      <HoverCard.Trigger asChild>
        <Link to={`/users/${userId}`} className={styles.link}>
          {name}
        </Link>
      </HoverCard.Trigger>

      <HoverCard.Portal>
        <HoverCard.Content className={styles.card} sideOffset={8} align="start">
          {status === "error" && (
            <p className={styles.message}>Couldn't load profile.</p>
          )}

          {(status === "idle" || status === "loading") && (
            <p className={styles.message}>Loading...</p>
          )}

          {status === "ready" && profile && (
            <>
              <div className={styles.header}>
                <Avatar name={name} size="48" round />
                <div>
                  <p className={styles.name}>{name}</p>
                  <p className={styles.meta}>
                    Member since {formatMonthYear(profile.user.joinedAt)}
                  </p>
                </div>
              </div>

              <div className={styles.stats}>
                <div>
                  <p className={styles.statNumber}>
                    {profile.stats.questionCount}
                  </p>
                  <p className={styles.statLabel}>Questions</p>
                </div>
                <div>
                  <p className={styles.statNumber}>
                    {profile.stats.answerCount}
                  </p>
                  <p className={styles.statLabel}>Answers</p>
                </div>
                <div>
                  <p className={styles.statNumber}>
                    {profile.stats.answersReceived}
                  </p>
                  <p className={styles.statLabel}>Received</p>
                </div>
              </div>

              <Link to={`/users/${userId}`} className={styles.viewLink}>
                View full profile
              </Link>
            </>
          )}
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

export default UserHoverCard;
