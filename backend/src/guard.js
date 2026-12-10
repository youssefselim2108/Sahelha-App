// Role check on every protected endpoint (NFR security: role check on every endpoint)
const jwt = require('jsonwebtoken');
const { HttpError } = require('./errors');
const C = require('./config');

const sign = (user) => jwt.sign({ sub: String(user._id), role: user.role }, C.JWT_SECRET, { expiresIn: C.TOKEN_TTL });

const guard = (...roles) => (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer /, '');
  try {
    const { sub, role } = jwt.verify(token, C.JWT_SECRET);
    req.user = { id: sub, role };
  } catch {
    return next(new HttpError(401, 'Sign in first'));
  }
  if (roles.length && !roles.includes(req.user.role)) return next(new HttpError(403, 'Not allowed for your role'));
  next();
};

module.exports = { sign, guard };
