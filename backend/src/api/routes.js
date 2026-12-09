import express from "express";
import bookmarkRoutes from "./bookmark/routes/bookmark.routes.js";
import authRoutes from "./auth/routes/auth.routes.js";
import questionRoutes from "./question/routes/question.routes.js";
import answerRoutes from "./answer/routes/answer.routes.js";
import ragRoutes from "./rag/routes/rag.routes.js";
import moderationRoutes from "./moderation/routes/moderation.routes.js";
import notificationRoutes from "./notification/routes/notification.routes.js";
import userRoutes from "./user/routes/user.routes.js";

export const mainRouter = express.Router();

// Authentication routes
mainRouter.use("/auth", authRoutes);

// Questions routes
mainRouter.use("/questions", questionRoutes);

// Answers routes
mainRouter.use("/answers", answerRoutes);

// Bookmark routes
mainRouter.use("/bookmarks", bookmarkRoutes);

// RAG routes
mainRouter.use("/rag", ragRoutes);

// Admin moderation routes
mainRouter.use("/admin", moderationRoutes);

// Notification routes
mainRouter.use("/notifications", notificationRoutes);

// User profile & account settings routes
mainRouter.use("/users", userRoutes);
