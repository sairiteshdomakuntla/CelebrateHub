const { withAndroidManifest } = require("expo/config-plugins");

/**
 * Enables android:usesCleartextTraffic="true" on <application> so release APKs
 * can reach HTTP API endpoints (e.g. EC2 IP over port 5000).
 */
module.exports = function withCleartextTraffic(config) {
  return withAndroidManifest(config, (config) => {
    const app = config.modResults.manifest.application?.[0];
    if (app?.$) {
      app.$["android:usesCleartextTraffic"] = "true";
    }
    return config;
  });
};

