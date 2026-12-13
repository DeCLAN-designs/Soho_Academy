const { createAccessToken } = require('../../src/utils/token');

const makeToken = ({
  sub = 1,
  role = 'Admin',
  firstName = 'Test',
  lastName = 'User',
  mustChangePassword = false,
} = {}) => {
  const payload = { sub, role, firstName, lastName, mustChangePassword };
  return createAccessToken(payload);
};

module.exports = { makeToken };
