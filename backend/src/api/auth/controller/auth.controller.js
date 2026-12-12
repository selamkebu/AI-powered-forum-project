import { StatusCodes } from 'http-status-codes';
import {
  registerService,
  loginService,
  googleLoginService,
} from '../service/auth.service.js';
import {
  requestPasswordResetService,
  resetPasswordService,
} from '../service/password-reset.service.js';

/**
 * Handles user registration requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */

export const registerController = async (req, res, next) => {
  try {
    const { firstName, lastName, email, password } = req.body;

    const newUser = await registerService({
      firstName,
      lastName,
      email,
      password,
    });

    res.status(StatusCodes.CREATED).json({
      success: true,
      message: 'User registered successfully.',
      user: newUser,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * Handles user login requests.
 *
 * @param {import('express').Request} req - The Express request object.
 * @param {import('express').Response} res - The Express response object.
 * @param {import('express').NextFunction} next - The Express next function.
 * @returns {Promise<void>}
 */
export const loginController = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const authResult = await loginService({ email, password });

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Login successful.',
      user: authResult.user,
      token: authResult.token,
    });
  } catch (error) {
    next(error);
  }
};

export const googleLoginController = async (req, res, next) => {
  try {
    // The credential is a Google-issued ID token, not a Google access token.
    const authResult = await googleLoginService(req.body.credential);

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Google sign-in successful.',
      user: authResult.user,
      token: authResult.token,
    });
  } catch (error) {
    next(error);
  }
};

export const requestPasswordResetController = async (req, res, next) => {
  try {
    await requestPasswordResetService(req.body.email);

    res.status(StatusCodes.OK).json({
      success: true,
      message:
        'If an account exists for that email, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
};

export const resetPasswordController = async (req, res, next) => {
  try {
    const { token, password } = req.body;
    await resetPasswordService({ token, password });

    res.status(StatusCodes.OK).json({
      success: true,
      message: 'Your password has been reset successfully.',
    });
  } catch (error) {
    next(error);
  }
};
