import { StatusCodes } from "http-status-codes";
import {
  listFlagsService,
  resolveFlagService,
} from "../service/moderation.service.js";

export const listFlagsController = async (req, res, next) => {
  try {
    const { status = "pending", page = 1, limit = 20 } = req.query;
    const data = await listFlagsService({ status, page, limit });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Flags retrieved",
      data,
    });
  } catch (error) {
    next(error);
  }
};

export const resolveFlagController = async (req, res, next) => {
  try {
    const data = await resolveFlagService({
      flagId: Number(req.params.flagId),
      action: req.body.action,
      adminId: req.user.id,
    });
    res.status(StatusCodes.OK).json({
      success: true,
      message: "Flag resolved",
      data,
    });
  } catch (error) {
    next(error);
  }
};
