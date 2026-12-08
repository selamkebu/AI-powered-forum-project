import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  LogOut,
  MessageSquare,
  FileText,
  Bookmark,
  ShieldAlert,
  ChevronRight,
  SquarePen,
} from "lucide-react";
import { useAuth } from "../../contexts/AuthContext";
import { getUserInitials, resolveAvatarUrl } from "../../lib/avatar";
import styles from "./Sidebar.module.css";

/**
 * Primary navigation: paths must match `App.jsx` routes.
 * Add rows here when you ship new sections (e.g. Admin, Bookmarks).
 */
const NAV_ITEMS = [
  { icon: LayoutDashboard, label: "Home", path: "/dashboard" },
  { icon: MessageSquare, label: "Your Topics", path: "/my-questions" },
  { icon: Bookmark, label: "Saved", path: "/saved" },
  { icon: FileText, label: "Knowledge Base", path: "/rag-documents" },
];

export default function Sidebar({ className = "" }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const isProfileActive = location.pathname === "/profile";
  const resolvedAvatarUrl = resolveAvatarUrl(user?.avatar);
  const showAvatarImage =
    Boolean(resolvedAvatarUrl) && failedAvatarUrl !== resolvedAvatarUrl;
  const navItems =
    user?.role === "admin"
      ? [
          ...NAV_ITEMS,
          {
            icon: ShieldAlert,
            label: "Moderation",
            path: "/admin/moderation",
          },
        ]
      : NAV_ITEMS;

  return (
    <aside className={`${styles.sidebar} ${className}`.trim()}>
      <div className={styles.sidebar__header}>
        <div
          className={styles.sidebar__branding}
          onClick={() => navigate("/")}
          title="Go to Home"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              navigate("/");
            }
          }}
        >
          <div className={styles.sidebar__logo} aria-hidden>
            <MessageSquare className={styles["sidebar__logo-icon"]} size={20} />
          </div>
          <div className={styles.sidebar__brandCopy}>
            <p className={styles.sidebar__title}>Evangadi Forum</p>
            <p className={styles.sidebar__tagline}>
              Learn together. Ask with context.
            </p>
          </div>
        </div>
      </div>

      <nav className={styles.sidebar__nav} aria-label="Main navigation">
        <p className={styles.sidebar__navLabel}>Navigate</p>
        {navItems.map((item) => (
          <div key={item.path} className={styles["sidebar__nav-item-wrapper"]}>
            <NavLink
              to={item.path}
              className={({ isActive }) =>
                `${styles.sidebar__link} ${
                  isActive
                    ? styles["sidebar__link--active"]
                    : styles["sidebar__link--inactive"]
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <item.icon
                    size={18}
                    className={`${styles.sidebar__icon} ${
                      isActive
                        ? styles["sidebar__icon--active"]
                        : styles["sidebar__icon--inactive"]
                    }`}
                  />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          </div>
        ))}
        <NavLink
          to="/questions/ask"
          aria-label="New question"
          title="New question"
          className={({ isActive }) =>
            `${styles.sidebar__link} ${styles.sidebar__mobileAsk} ${
              isActive
                ? styles["sidebar__link--active"]
                : styles["sidebar__link--inactive"]
            }`
          }
        >
          {({ isActive }) => (
            <>
              <SquarePen
                size={18}
                className={`${styles.sidebar__icon} ${
                  isActive
                    ? styles["sidebar__icon--active"]
                    : styles["sidebar__icon--inactive"]
                }`}
              />
              <span>Ask</span>
            </>
          )}
        </NavLink>
      </nav>

      <div className={styles.sidebar__footer}>
        <button
          type="button"
          onClick={() => navigate("/questions/ask")}
          className={styles.sidebar__button}
        >
          New Question
        </button>

        <div className={styles.sidebar__user}>
          <button
            type="button"
            onClick={() => navigate("/profile")}
            title="Open Profile Settings"
            aria-label="Open Profile Settings"
            className={`${styles.sidebar__profile} ${
              isProfileActive ? styles["sidebar__profile--active"] : ""
            }`}
          >
            <div className={styles.sidebar__avatar}>
              {showAvatarImage ? (
                <img
                  src={resolvedAvatarUrl}
                  alt={`${user?.firstName || ""} ${user?.lastName || ""}`.trim() || "User avatar"}
                  className={styles["sidebar__avatar-image"]}
                  onError={() => setFailedAvatarUrl(resolvedAvatarUrl)}
                />
              ) : (
                <span className={styles["sidebar__avatar-initials"]}>
                  {getUserInitials(user)}
                </span>
              )}
            </div>
            <div className={styles.sidebar__info}>
              <p className={styles.sidebar__name}>
                {user?.firstName} {user?.lastName}
              </p>
              <p className={styles.sidebar__role}>
                {user?.role === "admin" ? "Admin" : "Learner"}
              </p>
            </div>
            <ChevronRight size={14} className={styles.sidebar__profileChevron} />
          </button>

          <button
            type="button"
            onClick={logout}
            className={styles.sidebar__logout}
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </div>
    </aside>
  );
}