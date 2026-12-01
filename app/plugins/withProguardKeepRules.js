const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("expo/config-plugins");

/**
 * Release builds are shrunk with R8 (android.enableMinifyInReleaseBuilds=true).
 * react-native-maps pulls in androidx.work (WorkManager), which starts at app
 * launch and creates its Room database by reflection (WorkDatabase_Impl).
 * Without these rules R8 strips/renames that class and the app crashes on
 * startup with "Failed to create an instance of class
 * androidx.work.impl.WorkDatabase".
 */
const MARKER = "# celebratehub: keep rules";
const RULES = `
${MARKER}
-keep class androidx.work.impl.WorkDatabase_Impl { *; }
-keep class * extends androidx.room.RoomDatabase { <init>(...); }
-keep class androidx.work.** { *; }
-dontwarn androidx.work.**
`;

module.exports = function withProguardKeepRules(config) {
  return withDangerousMod(config, [
    "android",
    async (config) => {
      const file = path.join(config.modRequest.platformProjectRoot, "app", "proguard-rules.pro");
      const current = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
      if (!current.includes(MARKER)) fs.writeFileSync(file, current + RULES);
      return config;
    },
  ]);
};
