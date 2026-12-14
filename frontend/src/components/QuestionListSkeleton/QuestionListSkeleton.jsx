import styles from "./QuestionListSkeleton.module.css";

export default function QuestionListSkeleton({ count = 4 }) {
  return (
    <ul className={styles.list} aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li className={styles.card} key={index}>
          <span className={`${styles.placeholder} ${styles.avatar}`} />
          <div className={styles.content}>
            <span className={`${styles.placeholder} ${styles.title}`} />
            <span className={`${styles.placeholder} ${styles.excerpt}`} />
            <span className={`${styles.placeholder} ${styles.meta}`} />
            <span className={`${styles.placeholder} ${styles.action}`} />
          </div>
        </li>
      ))}
    </ul>
  );
}
