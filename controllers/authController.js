const crypto = require('crypto');
const User = require('../models/User');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt');
const { sendVerificationEmail, sendPasswordResetEmail } = require('../utils/email');

// Cookie options
const cookieOptions = (maxAge) => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: 'strict',
  maxAge,
});

// ─── Register ────────────────────────────────────────────────────────────────
exports.register = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    const existing = await User.findByEmail(email);
    if (existing) {
      return res.status(409).json({ message: 'Email already in use.' });
    }

    const verificationToken = crypto.randomBytes(32).toString('hex');
    const user = await User.create({
      name,
      email,
      password,
      emailVerificationToken: verificationToken,
      emailVerificationExpires: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24h
    });

    let emailSent = false;
    try {
      const emailResult = await sendVerificationEmail(email, verificationToken);
      emailSent = emailResult.delivered;
    } catch (emailErr) {
      // The account is already created; do not fail registration because email failed.
      console.error('Failed to send verification email:', emailErr.message);
    }

    res.status(201).json({
      message: emailSent
        ? 'Registration successful. Please check your email to verify your account.'
        : 'Registration successful. Email delivery is not configured, so check the server console for your verification link.',
      userId: user.id,
      emailSent,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Verify Email ────────────────────────────────────────────────────────────
exports.verifyEmail = async (req, res) => {
  try {
    const { token } = req.query;

    const user = await User.findByVerificationToken(token);
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired verification token.' });
    }

    await User.verifyEmail(user.id);

    res.json({ message: 'Email verified successfully. You can now log in.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Login ───────────────────────────────────────────────────────────────────
exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findByEmail(email, { includePassword: true });
    if (!user || !(await User.comparePassword(user, password))) {
      return res.status(401).json({ message: 'Invalid email or password.' });
    }

    const accessToken = generateAccessToken(user.id);
    const refreshToken = generateRefreshToken(user.id);

    // Store refresh token in DB
    await User.addRefreshToken(user.id, refreshToken);

    // Set cookies
    res.cookie('accessToken', accessToken, cookieOptions(15 * 60 * 1000)); // 15m
    res.cookie('refreshToken', refreshToken, cookieOptions(7 * 24 * 60 * 60 * 1000)); // 7d

    res.json({
      message: 'Login successful.',
      accessToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isVerified: user.isVerified,
      },
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Refresh Token ───────────────────────────────────────────────────────────
exports.refreshToken = async (req, res) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;

    if (!token) {
      return res.status(401).json({ message: 'Refresh token not provided.' });
    }

    const decoded = verifyRefreshToken(token);
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: 'User not found.' });
    }

    const storedToken = await User.hasRefreshToken(user.id, token);
    if (!storedToken) {
      return res.status(401).json({ message: 'Invalid refresh token.' });
    }

    // Rotate refresh token
    await User.removeRefreshToken(user.id, token);
    const newRefreshToken = generateRefreshToken(user.id);
    await User.addRefreshToken(user.id, newRefreshToken);

    const newAccessToken = generateAccessToken(user.id);

    res.cookie('accessToken', newAccessToken, cookieOptions(15 * 60 * 1000));
    res.cookie('refreshToken', newRefreshToken, cookieOptions(7 * 24 * 60 * 60 * 1000));

    res.json({ accessToken: newAccessToken });
  } catch (err) {
    res.status(401).json({ message: 'Invalid or expired refresh token.' });
  }
};

// ─── Logout ──────────────────────────────────────────────────────────────────
exports.logout = async (req, res) => {
  try {
    const token = req.cookies?.refreshToken || req.body?.refreshToken;

    if (token) {
      await User.removeRefreshToken(req.user.id, token);
    }

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out successfully.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Logout All Devices ──────────────────────────────────────────────────────
exports.logoutAll = async (req, res) => {
  try {
    await User.removeAllRefreshTokens(req.user.id);

    res.clearCookie('accessToken');
    res.clearCookie('refreshToken');
    res.json({ message: 'Logged out from all devices.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Get Me ──────────────────────────────────────────────────────────────────
exports.getMe = async (req, res) => {
  res.json({
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
      isVerified: req.user.isVerified,
      createdAt: req.user.createdAt,
    },
  });
};

// ─── Forgot Password ─────────────────────────────────────────────────────────
exports.forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;
    const user = await User.findByEmail(email);

    // Always return success to prevent email enumeration
    if (!user) {
      return res.json({ message: 'If that email exists, a reset link has been sent.' });
    }

    const resetToken = crypto.randomBytes(32).toString('hex');
    await User.setResetToken(user.id, resetToken, new Date(Date.now() + 60 * 60 * 1000)); // 1h

    let emailSent = false;
    try {
      const emailResult = await sendPasswordResetEmail(email, resetToken);
      emailSent = emailResult.delivered;
    } catch (emailErr) {
      console.error('Failed to send password reset email:', emailErr.message);
    }

    res.json({
      message: emailSent
        ? 'If that email exists, a reset link has been sent.'
        : 'If that email exists, a reset link has been generated. Email delivery is not configured, so check the server console for the link.',
      emailSent,
    });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Reset Password ──────────────────────────────────────────────────────────
exports.resetPassword = async (req, res) => {
  try {
    const { token } = req.query;
    const { password } = req.body;

    const user = await User.findByResetToken(token);
    if (!user) {
      return res.status(400).json({ message: 'Invalid or expired reset token.' });
    }

    await User.updatePassword(user.id, password, { clearResetToken: true, clearSessions: true });

    res.json({ message: 'Password reset successful. Please log in with your new password.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};

// ─── Change Password ─────────────────────────────────────────────────────────
exports.changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user.id, { includePassword: true });

    if (!(await User.comparePassword(user, currentPassword))) {
      return res.status(400).json({ message: 'Current password is incorrect.' });
    }

    await User.updatePassword(user.id, newPassword);

    res.json({ message: 'Password changed successfully.' });
  } catch (err) {
    res.status(500).json({ message: 'Server error.', error: err.message });
  }
};
