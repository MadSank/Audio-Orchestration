// Play Store builds are signed with the owner's upload key. The key and its passwords never go in
// the repo: they are read from Gradle properties, normally in %USERPROFILE%\.gradle\gradle.properties:
//   SAICS_UPLOAD_STORE_FILE=C:/path/to/saics-upload.jks
//   SAICS_UPLOAD_STORE_PASSWORD=...
//   SAICS_UPLOAD_KEY_ALIAS=saics-upload
//   SAICS_UPLOAD_KEY_PASSWORD=...
// Without them a release build is signed with the debug key, as before: fine on the owner's own
// phone, refused by Play Console.
const { withAppBuildGradle } = require("expo/config-plugins");

const MARK = "// saics: release signing";

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, (cfg) => {
    let g = cfg.modResults.contents;
    if (g.includes(MARK)) return cfg;
    g = g.replace(
      /signingConfigs \{\n/,
      `signingConfigs {
        ${MARK}
        if (project.hasProperty('SAICS_UPLOAD_STORE_FILE')) {
            release {
                storeFile file(SAICS_UPLOAD_STORE_FILE)
                storePassword SAICS_UPLOAD_STORE_PASSWORD
                keyAlias SAICS_UPLOAD_KEY_ALIAS
                keyPassword SAICS_UPLOAD_KEY_PASSWORD
            }
        }
`,
    );
    g = g.replace(
      /(release \{\n(\s*)\/\/ Caution![^\n]*\n[^\n]*\n\s*)signingConfig signingConfigs\.debug/,
      "$1signingConfig project.hasProperty('SAICS_UPLOAD_STORE_FILE') ? signingConfigs.release : signingConfigs.debug",
    );
    // Expo's template changed: fail the build rather than ship a debug-signed release.
    if (!g.includes(MARK) || !g.includes("signingConfig project.hasProperty('SAICS_UPLOAD_STORE_FILE')")) {
      throw new Error("withReleaseSigning: app/build.gradle no longer looks as expected; update plugins/withReleaseSigning.js");
    }
    cfg.modResults.contents = g;
    return cfg;
  });
};
