const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// The example runs the library straight from ../src (installed as "file:.."), so an
// edit to the library shows up on reload with no build step.
const projectRoot = __dirname;
const libraryRoot = path.resolve(projectRoot, '..');
const libraryModules = path.join(libraryRoot, 'node_modules');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [libraryRoot];

// The library's own node_modules holds react and react-native as dev dependencies
// (for its type-check). If Metro could see them, the library would get a second React
// and every hook would throw. Hide that folder so the library resolves react,
// react-native and expo-secure-store from the example — exactly as an app that
// installed it from npm would.
const escape = (p) => p.replace(/[/\\]/g, '[/\\\\]').replace(/\./g, '\\.');
config.resolver.blockList = [new RegExp(`^${escape(libraryModules)}[/\\\\].*$`)];
config.resolver.nodeModulesPaths = [path.join(projectRoot, 'node_modules')];

module.exports = config;
