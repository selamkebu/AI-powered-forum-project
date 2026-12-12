import express from 'express';
import {
  registerController,
  loginController,
  googleLoginController,
  requestPasswordResetController,
  resetPasswordController,
} from '../controller/auth.controller.js';
import {
  registerValidation,
  loginValidation,
  googleLoginValidation,
  requestPasswordResetValidation,
  resetPasswordValidation,
} from '../validations/auth.validation.js';

const router = express.Router();

/**
 * @route POST /api/auth/register
 * @desc Register a new user
 * @access Public
 */
router.post('/register', registerValidation, registerController);

/**
 * @route POST /api/auth/login
 * @desc Authenticate user and get token
 * @access Public
 */
router.post('/login', loginValidation, loginController);

/**
 * @route POST /api/auth/google
 * @desc Authenticate with a Google Identity Services ID token
 * @access Public
 */
router.post('/google', googleLoginValidation, googleLoginController);

/**
 * @route POST /api/auth/forgot-password
 * @desc Send a password reset link when the email belongs to an account
 * @access Public
 */
router.post(
  '/forgot-password',
  requestPasswordResetValidation,
  requestPasswordResetController,
);

/**
 * @route POST /api/auth/reset-password
 * @desc Set a new password using a one-time reset token
 * @access Public
 */
router.post(
  '/reset-password',
  resetPasswordValidation,
  resetPasswordController,
);

export default router;
