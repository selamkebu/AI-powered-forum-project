// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { getUserInitials, resolveAvatarUrl } from '../../lib/avatar';
import Profile from './Profile';

const mockNavigate = vi.fn();
const mockUpdateUser = vi.fn();
const mockGetMyProfile = vi.fn();
const mockUpdateProfile = vi.fn();
const mockUploadAvatar = vi.fn();
const mockRemoveAvatar = vi.fn();
const mockChangePassword = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({
    user: {
      id: 1,
      firstName: 'Karim',
      lastName: 'Dev',
      email: 'karim@example.com',
      role: 'user',
      avatar: '/api/users/1/avatar?v=1000',
    },
    updateUser: mockUpdateUser,
  }),
}));

vi.mock('../../services/user/user.service', () => ({
  userService: {
    getMyProfile: (...args) => mockGetMyProfile(...args),
    updateProfile: (...args) => mockUpdateProfile(...args),
    uploadAvatar: (...args) => mockUploadAvatar(...args),
    removeAvatar: (...args) => mockRemoveAvatar(...args),
    changePassword: (...args) => mockChangePassword(...args),
  },
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('avatar helpers', () => {
  it('resolves relative API avatar paths and preserves absolute URLs', () => {
    expect(resolveAvatarUrl(null)).toBeNull();
    expect(resolveAvatarUrl('   ')).toBeNull();
    expect(resolveAvatarUrl('https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png',
    );
    expect(resolveAvatarUrl('/api/users/1/avatar?v=123')).toMatch(
      /\/api\/users\/1\/avatar\?v=123$/,
    );
  });

  it('extracts uppercase initials cleanly', () => {
    expect(getUserInitials({ firstName: 'Karim', lastName: 'Dev' })).toBe('KD');
    expect(getUserInitials({ email: 'solo@example.com' })).toBe('S');
    expect(getUserInitials(null)).toBe('U');
  });
});

describe('Profile page', () => {
  const baseProfile = {
    id: 1,
    firstName: 'Karim',
    lastName: 'Dev',
    email: 'karim@example.com',
    role: 'user',
    avatar: '/api/users/1/avatar?v=1000',
    createdAt: '2026-11-22T18:42:34.000Z',
    stats: { questionsCount: 3, answersCount: 2 },
  };

  it('loads and displays profile stats and handles instant photo remove', async () => {
    mockGetMyProfile.mockResolvedValueOnce(baseProfile);
    mockRemoveAvatar.mockResolvedValueOnce({
      user: { ...baseProfile, avatar: null },
      message: 'Profile picture removed successfully.',
    });

    render(
      <MemoryRouter>
        <Profile />
      </MemoryRouter>,
    );

    expect(await screen.findByText('3')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /remove/i }));

    await waitFor(() => {
      expect(mockRemoveAvatar).toHaveBeenCalledTimes(1);
      expect(mockUpdateUser).toHaveBeenLastCalledWith({
        ...baseProfile,
        avatar: null,
      });
    });
    expect(
      screen.getByText('Profile picture removed successfully.'),
    ).toBeInTheDocument();
  });

  it('updates personal info with currentPassword and refreshes AuthContext', async () => {
    mockGetMyProfile.mockResolvedValueOnce(baseProfile);
    const updatedUser = {
      id: 1,
      firstName: 'Abdulkerim',
      lastName: 'Seid',
      email: 'karim.new@example.com',
      role: 'user',
      avatar: '/api/users/1/avatar?v=1000',
    };
    mockUpdateProfile.mockResolvedValueOnce({
      user: updatedUser,
      token: 'new-jwt-token',
      message: 'Profile updated successfully.',
    });

    render(
      <MemoryRouter>
        <Profile />
      </MemoryRouter>,
    );

    await screen.findByDisplayValue('Karim');

    fireEvent.change(screen.getByLabelText('First Name'), {
      target: { value: 'Abdulkerim' },
    });
    fireEvent.change(screen.getByLabelText('Last Name'), {
      target: { value: 'Seid' },
    });
    fireEvent.change(screen.getByLabelText('Email Address'), {
      target: { value: 'karim.new@example.com' },
    });
    fireEvent.change(
      screen.getByPlaceholderText('Enter your current password to confirm'),
      { target: { value: 'secret123' } },
    );

    fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => {
      expect(mockUpdateProfile).toHaveBeenCalledWith({
        firstName: 'Abdulkerim',
        lastName: 'Seid',
        email: 'karim.new@example.com',
        currentPassword: 'secret123',
      });
      expect(mockUpdateUser).toHaveBeenCalledWith(updatedUser, 'new-jwt-token');
    });
  });

  it('shows inline error on mismatching new/confirm passwords without calling API', async () => {
    mockGetMyProfile.mockResolvedValueOnce(baseProfile);

    render(
      <MemoryRouter>
        <Profile />
      </MemoryRouter>,
    );

    await screen.findByDisplayValue('Karim');

    fireEvent.change(screen.getByPlaceholderText('••••••••'), {
      target: { value: 'oldpass' },
    });
    fireEvent.change(screen.getByPlaceholderText('Min 6 chars'), {
      target: { value: 'newpass1' },
    });
    fireEvent.change(screen.getByPlaceholderText('Repeat password'), {
      target: { value: 'different' },
    });

    fireEvent.click(screen.getByRole('button', { name: /update password/i }));

    expect(
      await screen.findByText('Confirm password must match new password.'),
    ).toBeInTheDocument();
    expect(mockChangePassword).not.toHaveBeenCalled();
  });
});
