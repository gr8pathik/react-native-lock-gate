// Only the library's own tests; the example app is not part of the package.
// They cover the pure policy functions and the app-agnostic guard; none needs React Native.
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
};
