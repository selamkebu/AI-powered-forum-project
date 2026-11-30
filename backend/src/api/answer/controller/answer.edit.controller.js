import { StatusCodes } from "http-status-codes";
import { updateAnswerService } from "../service/answer.edit.service.js";

export const updateAnswerController = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { content } = req.body;
    const userId = req.user.id;
    const userRole = req.user.role;

    const updatedAnswer = await updateAnswerService({
      answerId: id,
      userId,
      userRole,
      content,
    });

    res.status(StatusCodes.OK).json({
      success: true,
      message: "Answer updated successfully",
      data: updatedAnswer,
    });
  } catch (error) {
    next(error);
  }
};
