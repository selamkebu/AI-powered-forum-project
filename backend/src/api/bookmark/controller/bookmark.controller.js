import { StatusCodes } from "http-status-codes";
import {
  toggleBookmarkService,
  getUserBookmarksService,
} from "../service/bookmark.service.js";

export const toggleBookmarkController = async (req, res, next) => {
  try {
    const { questionId } = req.body;
    const userId = req.user.id;

    if (!questionId) {
      return res.status(StatusCodes.BAD_REQUEST).json({
        success: false,
        message: "questionId is required",
      });
    }

    const result = await toggleBookmarkService({ userId, questionId });

    res.status(StatusCodes.OK).json({
      success: true,
      message: result.message,
      data: { bookmarked: result.bookmarked },
    });
  } catch (error) {
    next(error);
  }
};

export const getUserBookmarksController = async (req, res, next) => {
  try {
    const userId = req.user.id;
    const bookmarks = await getUserBookmarksService(userId);

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Bookmarks fetched successfully",
      data: bookmarks,
    });
  } catch (error) {
    next(error);
  }
};
