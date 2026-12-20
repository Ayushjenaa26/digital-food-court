const ROLES = Object.freeze({
  CUSTOMER: 'CUSTOMER',
  RESTAURANT: 'RESTAURANT',
  ADMIN: 'ADMIN',
});

module.exports = { ROLES, ROLE_LIST: Object.values(ROLES) };
