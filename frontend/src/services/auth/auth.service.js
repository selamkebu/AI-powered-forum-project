import { apiClient } from '../core/api.client.js';

/**
 * Registers a new user.
 * @param {Object} userData - User details for registration.
 */
async function register(userData) {
  try {
    const response = await apiClient.post('/api/auth/register', userData);
    return { user: response.data.user };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Logs in an existing user and stores their session in localStorage.
 * @param {Object} credentials - User login credentials.
 */
async function login(credentials) {
  try {
    const response = await apiClient.post('/api/auth/login', credentials);
    const { user, token } = response.data;

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));

    return { user, token };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Logs in (or registers) a user with a Google ID token and stores their session.
 *
 * Sends the credential returned by Google's sign-in button to the backend,
 * which verifies it and creates the account on first use. The application
 * JWT and user object are then saved to localStorage, the same way `login`
 * does for email/password sign-in.
 *
 * @param {string} credential - Google ID token from the GoogleLogin button.
 * @returns {Promise<{user: Object, token: string}>} The authenticated user and JWT.
 * @throws {Error} A user-friendly message if verification or the request fails.
 */
async function googleLogin(credential) {
  try {
    // Send the Google ID token to the backend for server-side verification.
    const response = await apiClient.post('/api/auth/google', { credential });
    const { user, token } = response.data;

    // Reuse the password-login session format for the application JWT.
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));

    return { user, token };
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Requests a password reset link for the given email.
 * @param {string} email - Email address of the account to reset.
 */
async function requestPasswordReset(email) {
  try {
    const response = await apiClient.post('/api/auth/forgot-password', {
      email,
    });
    return response.data;
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Sets a new password using a one-time reset token.
 * @param {Object} credentials - { token, password }
 */
async function resetPassword(credentials) {
  try {
    const response = await apiClient.post(
      '/api/auth/reset-password',
      credentials,
    );
    return response.data;
  } catch (error) {
    throw handleAuthError(error);
  }
}

/**
 * Logs out the current user by clearing localStorage.
 */
function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
}

/**
 * Retrieves the stored JWT token from localStorage.
 */
function getStoredToken() {
  return localStorage.getItem('token');
}

/**
 * Retrieves the stored user object from localStorage.
 */
function getStoredUser() {
  const userJson = localStorage.getItem('user');
  if (!userJson) return null;

  try {
    return JSON.parse(userJson);
  } catch (error) {
    // If JSON parsing fails, clear invalid data
    localStorage.removeItem('user');
    return null;
  }
}

/**
 * Checks if the user is currently authenticated based on local storage.
 */
function isAuthenticated() {
  return !!getStoredToken();
}

/**
 * Persists updated user details and/or a refreshed JWT token to localStorage.
 *
 * @param {Object|null} nextUser
 * @param {string|null} [nextToken]
 */
function updateSession(nextUser, nextToken) {
  if (nextUser) {
    localStorage.setItem('user', JSON.stringify(nextUser));
  }
  if (nextToken) {
    localStorage.setItem('token', nextToken);
  }
}

/**
 * Centralized error handler for auth service requests.
 */
function handleAuthError(error) {
  if (!error.response) {
    if (error.code === 'ECONNABORTED') {
      return new Error('Request timed out. Please try again.');
    }
    return new Error(
      'Unable to connect to server. Please check your internet connection.',
    );
  }

  const status = error.response.status;
  const backendMessage =
    error.response.data?.msg || error.response.data?.message;

  switch (status) {
    case 400:
      return new Error(backendMessage || 'Invalid input data.');
    case 401:
      return new Error(backendMessage || 'Invalid email or password.');
    case 500:
      return new Error(
        'Something went wrong on our end. Please try again later.',
      );
    default:
      return new Error(backendMessage || 'An unexpected error occurred.');
  }
}

/**
 * Service for handling auth-related requests.
 */
export const authService = {
  register,
  login,
  googleLogin,
  requestPasswordReset,
  resetPassword,
  logout,
  getStoredToken,
  getStoredUser,
  isAuthenticated,
  updateSession,
};
