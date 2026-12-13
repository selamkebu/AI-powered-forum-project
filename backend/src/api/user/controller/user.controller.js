import { StatusCodes } from "http-status-codes";
import { getUserDetailService } from "../service/user.service.js";

export let getUserDetailController = async (req, res, next) => {
  try {
    let { userId } = req.params;
    let userDetail = await getUserDetailService(userId);

    res.status(StatusCodes.OK).json({
      success: true,
      message: "User profile fetched successfully",
      data: userDetail,
    });
  } catch (error) {
    next(error);
  }
};
