import { body } from 'express-validator';
import { validationErrorHandler } from '../../../middleware/validation-handler.js';

// Each body(...) call is middleware that reads req.body.firstName and runs the checks in order. Each .withMessage() attaches an error message to the check just before it.
//generally we are recording errors

export const registerValidation = [
  body('firstName')
    .notEmpty()
    .withMessage('First name is required')
    .isString()
    .withMessage('First name must be a string')
    .isLength({ min: 3 })
    .withMessage('First name must be at least 3 characters long'),
  body('lastName')
    .notEmpty()
    .withMessage('Last name is required')
    .isString()
    .withMessage('Last name must be a string')
    .isLength({ min: 3 })
    .withMessage('Last name must be at least 3 characters long'),
  body('email')
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('A valid email address is required')
    .normalizeEmail(),
  body('password')
    .notEmpty()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),

  validationErrorHandler,
];

export const loginValidation = [
  body('email')
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('A valid email address is required')
    .normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),

  validationErrorHandler,
];

export const googleLoginValidation = [
  // Google Identity Services supplies the ID token in the credential field.
  body('credential')
    .isString()
    .withMessage('A valid Google credential is required')
    .notEmpty()
    .withMessage('A valid Google credential is required'),
  validationErrorHandler,
];

export const requestPasswordResetValidation = [
  body('email')
    .trim()
    .notEmpty()
    .withMessage('Email is required')
    .isEmail()
    .withMessage('A valid email address is required')
    .normalizeEmail(),
  validationErrorHandler,
];

export const resetPasswordValidation = [
  body('token')
    .isString()
    .withMessage('A valid password reset token is required')
    .matches(/^[a-f0-9]{64}$/i)
    .withMessage('A valid password reset token is required'),
  body('password')
    .isString()
    .withMessage('Password is required')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  validationErrorHandler,
];
