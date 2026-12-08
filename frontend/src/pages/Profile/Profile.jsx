import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Camera, CheckCircle2, AlertCircle, Trash2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { getUserInitials, resolveAvatarUrl } from '../../lib/avatar';
import { userService } from '../../services/user/user.service';
import styles from './Profile.module.css';

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

function formatMemberSince(dateValue) {
  if (!dateValue) return '—';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  });
}

export default function Profile() {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef(null);

  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);

  // Feedback banner state
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message: string }

  // Personal info form state
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [email, setEmail] = useState(user?.email || '');
  const [profileCurrentPassword, setProfileCurrentPassword] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar mutation state
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    let active = true;

    const loadProfile = async () => {
      try {
        setLoadingProfile(true);
        const data = await userService.getMyProfile();
        if (!active) return;

        setProfile(data);
        setFirstName(data.firstName || '');
        setLastName(data.lastName || '');
        setEmail(data.email || '');

        updateUser({
          id: data.id,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          role: data.role,
          avatar: data.avatar,
        });
      } catch (error) {
        if (!active) return;
        setFeedback({
          type: 'error',
          message: error.message || 'Failed to load profile.',
        });
      } finally {
        if (active) {
          setLoadingProfile(false);
        }
      }
    };

    loadProfile();
    return () => {
      active = false;
    };
    // Run once on mount to fetch fresh profile & stats.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const displayUser = profile || user;
  const resolvedAvatarUrl = resolveAvatarUrl(displayUser?.avatar);
  const showAvatarImage =
    Boolean(resolvedAvatarUrl) && failedAvatarUrl !== resolvedAvatarUrl;
  const roleLabel = displayUser?.role === 'admin' ? 'Admin' : 'Learner';

  const handleAvatarSelected = async event => {
    const file = event.target.files?.[0];
    // Reset input so re-selecting the same file still fires onChange.
    event.target.value = '';
    if (!file) return;

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
      setFeedback({
        type: 'error',
        message: 'Only JPG, PNG, and WEBP image files are allowed.',
      });
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      setFeedback({
        type: 'error',
        message: 'File too large. Maximum size is 2MB.',
      });
      return;
    }

    try {
      setUploadingAvatar(true);
      setFeedback(null);
      const result = await userService.uploadAvatar(file);
      setFailedAvatarUrl(null);
      setProfile(prev => (prev ? { ...prev, ...result.user } : result.user));
      updateUser(result.user);
      setFeedback({
        type: 'success',
        message: result.message || 'Profile picture updated successfully.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Failed to upload profile picture.',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    try {
      setRemovingAvatar(true);
      setFeedback(null);
      const result = await userService.removeAvatar();
      setFailedAvatarUrl(null);
      setProfile(prev => (prev ? { ...prev, ...result.user } : result.user));
      updateUser(result.user);
      setFeedback({
        type: 'success',
        message: result.message || 'Profile picture removed successfully.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Failed to remove profile picture.',
      });
    } finally {
      setRemovingAvatar(false);
    }
  };

  const handleResetPersonalInfo = () => {
    const source = profile || user;
    setFirstName(source?.firstName || '');
    setLastName(source?.lastName || '');
    setEmail(source?.email || '');
    setProfileCurrentPassword('');
    setFeedback(null);
  };

  const handleSaveProfile = async event => {
    event.preventDefault();

    const trimmedFirst = firstName.trim();
    const trimmedLast = lastName.trim();
    const trimmedEmail = email.trim().toLowerCase();

    if (trimmedFirst.length < 3 || trimmedLast.length < 3) {
      setFeedback({
        type: 'error',
        message: 'First name and last name must be at least 3 characters.',
      });
      return;
    }

    if (!profileCurrentPassword) {
      setFeedback({
        type: 'error',
        message: 'Current password is required to save profile changes.',
      });
      return;
    }

    try {
      setSavingProfile(true);
      setFeedback(null);
      const result = await userService.updateProfile({
        firstName: trimmedFirst,
        lastName: trimmedLast,
        email: trimmedEmail,
        currentPassword: profileCurrentPassword,
      });

      setProfile(prev => (prev ? { ...prev, ...result.user } : result.user));
      setFirstName(result.user.firstName);
      setLastName(result.user.lastName);
      setEmail(result.user.email);
      setProfileCurrentPassword('');
      updateUser(result.user, result.token);

      setFeedback({
        type: 'success',
        message: result.message || 'Profile updated successfully.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Failed to update profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async event => {
    event.preventDefault();

    if (newPassword.length < 6) {
      setFeedback({
        type: 'error',
        message: 'New password must be at least 6 characters.',
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      setFeedback({
        type: 'error',
        message: 'Confirm password must match new password.',
      });
      return;
    }

    try {
      setSavingPassword(true);
      setFeedback(null);
      const result = await userService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({
        type: 'success',
        message: result.message || 'Password updated successfully.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        message: error.message || 'Failed to update password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className={styles.profile}>
      <div className={styles.profile__topBar}>
        <button
          type="button"
          onClick={() => navigate('/dashboard')}
          className={styles.profile__backBtn}
        >
          <ArrowLeft size={16} />
          <span>Back to Home</span>
        </button>
        <span className={styles.profile__routeTag}>Account Settings</span>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`${styles.profile__banner} ${
            feedback.type === 'error'
              ? styles['profile__banner--error']
              : styles['profile__banner--success']
          }`}
        >
          <div className={styles.profile__bannerContent}>
            {feedback.type === 'error' ? (
              <AlertCircle size={16} />
            ) : (
              <CheckCircle2 size={16} />
            )}
            <span>{feedback.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className={styles.profile__bannerDismiss}
          >
            Dismiss
          </button>
        </div>
      )}

      <section className={styles.profile__card}>
        <div className={styles.profile__heroTop}>
          <div className={styles.profile__identity}>
            <div className={styles.profile__avatarLg}>
              {showAvatarImage ? (
                <img
                  src={resolvedAvatarUrl}
                  alt={`${displayUser?.firstName || ''} ${displayUser?.lastName || ''}`.trim() || 'User avatar'}
                  onError={() => setFailedAvatarUrl(resolvedAvatarUrl)}
                />
              ) : (
                <span>{getUserInitials(displayUser)}</span>
              )}
            </div>

            <div className={styles.profile__identityCopy}>
              <div className={styles.profile__nameRow}>
                <h1 className={styles.profile__fullName}>
                  {displayUser
                    ? `${displayUser.firstName} ${displayUser.lastName}`
                    : 'Loading...'}
                </h1>
                <span className={styles.profile__roleBadge}>{roleLabel}</span>
              </div>
              <p className={styles.profile__emailText}>
                {displayUser?.email || ''}
              </p>
              <p className={styles.profile__photoHint}>
                JPG, PNG, or WEBP up to 2 MB. Removing reverts to initials.
              </p>
            </div>
          </div>

          <div className={styles.profile__photoActions}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleAvatarSelected}
              className={styles.profile__fileInput}
              aria-label="Upload profile photo"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar || removingAvatar}
              className={styles.profile__btnPrimary}
            >
              <Camera size={15} />
              <span>{uploadingAvatar ? 'Uploading...' : 'Upload Photo'}</span>
            </button>

            <button
              type="button"
              onClick={handleRemoveAvatar}
              disabled={!displayUser?.avatar || uploadingAvatar || removingAvatar}
              className={styles.profile__btnDanger}
            >
              <Trash2 size={15} />
              <span>{removingAvatar ? 'Removing...' : 'Remove'}</span>
            </button>
          </div>
        </div>

        <div className={styles.profile__statsGrid}>
          <div className={styles.profile__statBox}>
            <span className={styles.profile__statLabel}>Questions</span>
            <strong className={styles.profile__statValue}>
              {loadingProfile ? '—' : profile?.stats?.questionsCount ?? 0}
            </strong>
          </div>
          <div className={styles.profile__statBox}>
            <span className={styles.profile__statLabel}>Answers</span>
            <strong className={styles.profile__statValue}>
              {loadingProfile ? '—' : profile?.stats?.answersCount ?? 0}
            </strong>
          </div>
          <div className={styles.profile__statBox}>
            <span className={styles.profile__statLabel}>Member Since</span>
            <strong className={styles.profile__statValue}>
              {loadingProfile ? '—' : formatMemberSince(profile?.createdAt)}
            </strong>
          </div>
        </div>
      </section>

      <div className={styles.profile__formsGrid}>
        <form
          onSubmit={handleSaveProfile}
          className={`${styles.profile__card} ${styles.profile__formCard}`}
        >
          <div className={styles.profile__formFields}>
            <div>
              <p className={styles.profile__eyebrow}>Account Details</p>
              <h2 className={styles.profile__sectionTitle}>
                Personal Information
              </h2>
              <p className={styles.profile__sectionSub}>
                Current password is required to save name or email changes.
              </p>
            </div>

            <div className={styles.profile__twoCol}>
              <div className={styles.profile__field}>
                <label htmlFor="profileFirstName">First Name</label>
                <input
                  id="profileFirstName"
                  type="text"
                  value={firstName}
                  onChange={e => setFirstName(e.target.value)}
                  minLength={3}
                  maxLength={50}
                  required
                />
              </div>

              <div className={styles.profile__field}>
                <label htmlFor="profileLastName">Last Name</label>
                <input
                  id="profileLastName"
                  type="text"
                  value={lastName}
                  onChange={e => setLastName(e.target.value)}
                  minLength={3}
                  maxLength={50}
                  required
                />
              </div>
            </div>

            <div className={styles.profile__field}>
              <label htmlFor="profileEmail">Email Address</label>
              <input
                id="profileEmail"
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                maxLength={320}
                required
              />
            </div>

            <div className={styles.profile__field}>
              <label
                htmlFor="profileCurrentPassword"
                className={styles['profile__label--required']}
              >
                Current Password
              </label>
              <input
                id="profileCurrentPassword"
                type="password"
                value={profileCurrentPassword}
                onChange={e => setProfileCurrentPassword(e.target.value)}
                placeholder="Enter your current password to confirm"
                required
              />
            </div>
          </div>

          <div className={styles.profile__formFooter}>
            <button
              type="button"
              onClick={handleResetPersonalInfo}
              disabled={savingProfile}
              className={styles.profile__btnGhost}
            >
              Reset
            </button>
            <button
              type="submit"
              disabled={savingProfile}
              className={styles.profile__btnPrimary}
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>

        <form
          onSubmit={handleChangePassword}
          className={`${styles.profile__card} ${styles.profile__formCard}`}
        >
          <div className={styles.profile__formFields}>
            <div>
              <p
                className={`${styles.profile__eyebrow} ${styles['profile__eyebrow--muted']}`}
              >
                Security
              </p>
              <h2 className={styles.profile__sectionTitle}>Change Password</h2>
              <p className={styles.profile__sectionSub}>
                Verify your current password before setting a new one.
              </p>
            </div>

            <div className={styles.profile__field}>
              <label htmlFor="securityCurrentPassword">Current Password</label>
              <input
                id="securityCurrentPassword"
                type="password"
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                placeholder="••••••••"
                required
              />
            </div>

            <div className={styles.profile__twoCol}>
              <div className={styles.profile__field}>
                <label htmlFor="securityNewPassword">New Password</label>
                <input
                  id="securityNewPassword"
                  type="password"
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Min 6 chars"
                  minLength={6}
                  maxLength={128}
                  required
                />
              </div>

              <div className={styles.profile__field}>
                <label htmlFor="securityConfirmPassword">
                  Confirm Password
                </label>
                <input
                  id="securityConfirmPassword"
                  type="password"
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  minLength={6}
                  maxLength={128}
                  required
                />
              </div>
            </div>
          </div>

          <div className={styles.profile__formFooter}>
            <button
              type="submit"
              disabled={savingPassword}
              className={styles.profile__btnDark}
            >
              {savingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
