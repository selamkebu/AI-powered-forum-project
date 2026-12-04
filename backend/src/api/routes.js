import express from "express";
import bookmarkRoutes from "./bookmark/routes/bookmark.routes.js";
import authRoutes from "./auth/routes/auth.routes.js";
import questionRoutes from "./question/routes/question.routes.js";
import answerRoutes from "./answer/routes/answer.routes.js";
import ragRoutes from "./rag/routes/rag.routes.js";

export const mainRouter = express.Router();

// Authentication routes
//  /api/auth
mainRouter.use("/auth", authRoutes);

//questions routes
//  /api/questions
mainRouter.use("/questions", questionRoutes);

//answers routes
//  /api/answers
mainRouter.use("/answers", answerRoutes);

//bookmark routes
//  /api/bookmarks  <-- ADDED THIS LINE
mainRouter.use("/bookmarks", bookmarkRoutes);

//rag routes
//  /api/rag
mainRouter.use("/rag", ragRoutes);
