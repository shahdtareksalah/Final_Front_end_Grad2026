const { withProjectBuildGradle } = require('@expo/config-plugins');

module.exports = function withAndroidXFix(config) {
  return withProjectBuildGradle(config, async (config) => {
    const buildGradle = config.modResults.contents;
    
    if (buildGradle.includes("exclude group: 'com.android.support'")) {
      return config;
    }

    const fix = `
allprojects {
    configurations.all {
        resolutionStrategy {
            exclude group: "com.android.support", module: "support-compat"
            exclude group: "com.android.support", module: "support-core-utils"
            exclude group: "com.android.support", module: "support-core-ui"
            exclude group: "com.android.support", module: "support-media-compat"
            exclude group: "com.android.support", module: "support-fragment"
            exclude group: "com.android.support", module: "support-v4"
        }
    }
}
`;
    config.modResults.contents = buildGradle + fix;
    return config;
  });
};