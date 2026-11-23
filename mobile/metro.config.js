// Metro (the app's bundler) with Sentry's settings, plus the repo's shared/ folder
// (money maths, phone, wording) that the website uses too.
const path = require("path");
const { getSentryExpoConfig } = require("@sentry/react-native/metro");

const config = getSentryExpoConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../shared")];
module.exports = config;
