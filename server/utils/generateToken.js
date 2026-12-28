import jwt from 'jsonwebtoken';

export const generateToken = (id, expiresIn) =>
  jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: expiresIn || process.env.JWT_EXPIRES_IN || '7d',
  });