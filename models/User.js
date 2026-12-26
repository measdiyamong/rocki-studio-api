const bcrypt = require('bcryptjs');
const { query } = require('../config/db');

const USER_COLUMNS = `
  id, name, email, role, is_verified, created_at, updated_at
`;

const toUser = (row) => {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    isVerified: row.is_verified,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const findByEmail = async (email, { includePassword = false } = {}) => {
  const columns = includePassword ? `${USER_COLUMNS}, password` : USER_COLUMNS;
  const result = await query(`SELECT ${columns} FROM users WHERE email = $1`, [email]);
  if (!result.rows[0]) return null;
  const user = toUser(result.rows[0]);
  if (includePassword) user.password = result.rows[0].password;
  return user;
};

const findById = async (id, { includePassword = false } = {}) => {
  const columns = includePassword ? `${USER_COLUMNS}, password` : USER_COLUMNS;
  const result = await query(`SELECT ${columns} FROM users WHERE id = $1`, [id]);
  if (!result.rows[0]) return null;
  const user = toUser(result.rows[0]);
  if (includePassword) user.password = result.rows[0].password;
  return user;
};

const create = async ({ name, email, password, emailVerificationToken, emailVerificationExpires }) => {
  const hashedPassword = await bcrypt.hash(password, 12);
  const result = await query(
    `INSERT INTO users (name, email, password, email_verification_token, email_verification_expires)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING ${USER_COLUMNS}`,
    [name, email, hashedPassword, emailVerificationToken, emailVerificationExpires],
  );
  return toUser(result.rows[0]);
};

const comparePassword = (user, candidatePassword) => bcrypt.compare(candidatePassword, user.password);

const findByVerificationToken = async (token) => {
  const result = await query(
    `SELECT ${USER_COLUMNS} FROM users
     WHERE email_verification_token = $1 AND email_verification_expires > NOW()`,
    [token],
  );
  return toUser(result.rows[0]);
};

const verifyEmail = async (id) => {
  await query(
    `UPDATE users
     SET is_verified = TRUE,
         email_verification_token = NULL,
         email_verification_expires = NULL,
         updated_at = NOW()
     WHERE id = $1`,
    [id],
  );
};

const findByResetToken = async (token) => {
  const result = await query(
    `SELECT ${USER_COLUMNS} FROM users
     WHERE reset_password_token = $1 AND reset_password_expires > NOW()`,
    [token],
  );
  return toUser(result.rows[0]);
};

const setResetToken = async (id, resetPasswordToken, resetPasswordExpires) => {
  await query(
    `UPDATE users
     SET reset_password_token = $1, reset_password_expires = $2, updated_at = NOW()
     WHERE id = $3`,
    [resetPasswordToken, resetPasswordExpires, id],
  );
};

const updatePassword = async (id, newPassword, { clearResetToken = false, clearSessions = false } = {}) => {
  const hashedPassword = await bcrypt.hash(newPassword, 12);
  await query(
    `UPDATE users
     SET password = $1,
         reset_password_token = CASE WHEN $2 THEN NULL ELSE reset_password_token END,
         reset_password_expires = CASE WHEN $2 THEN NULL ELSE reset_password_expires END,
         updated_at = NOW()
     WHERE id = $3`,
    [hashedPassword, clearResetToken, id],
  );
  if (clearSessions) {
    await removeAllRefreshTokens(id);
  }
};

const addRefreshToken = async (userId, token) => {
  await query('INSERT INTO refresh_tokens (user_id, token) VALUES ($1, $2)', [userId, token]);
};

const hasRefreshToken = async (userId, token) => {
  const result = await query(
    'SELECT 1 FROM refresh_tokens WHERE user_id = $1 AND token = $2 LIMIT 1',
    [userId, token],
  );
  return result.rowCount > 0;
};

const removeRefreshToken = async (userId, token) => {
  await query('DELETE FROM refresh_tokens WHERE user_id = $1 AND token = $2', [userId, token]);
};

const removeAllRefreshTokens = async (userId) => {
  await query('DELETE FROM refresh_tokens WHERE user_id = $1', [userId]);
};

module.exports = {
  findByEmail,
  findById,
  create,
  comparePassword,
  findByVerificationToken,
  verifyEmail,
  findByResetToken,
  setResetToken,
  updatePassword,
  addRefreshToken,
  hasRefreshToken,
  removeRefreshToken,
  removeAllRefreshTokens,
};
