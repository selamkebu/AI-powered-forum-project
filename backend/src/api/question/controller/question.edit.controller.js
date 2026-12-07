import { StatusCodes } from "http-status-codes";
import {
  deleteQuestionService,
  updateQuestionService,
} from "../service/question.edit.service.js";

export const updateQuestionController = async (req, res, next) => {
  try {
    const { questionHash } = req.params;
    const { title, content } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role; 

    const updatedQuestion = await updateQuestionService({
      questionHash,
      userId,
      userRole,
      title,
      content,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question updated successfully",
      data: updatedQuestion,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteQuestionController = async (req, res, next) => {
  try {
    const data = await deleteQuestionService({
      questionHash: req.params.questionHash,
      userId: req.user.id,
      userRole: req.user.role,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Question deleted successfully",
      data,
    });
  } catch (error) {
    next(error);
  }
};