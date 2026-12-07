const base = require('../../jest.config.base');
// Only the library's own tests; the example app is not part of the package.
module.exports = { ...base, roots: ['<rootDir>/src'] };
