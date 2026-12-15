// Extends app.json. package.json (bumped by changesets) is the source of
// truth for the app version; versionCode is derived so it always increases.
const { version } = require("./package.json")

function toVersionCode(versionName) {
  const parts = versionName.split("-")[0].split(".").map(Number)
  while (parts.length < 3) parts.push(0)
  return parts[0] * 10000 + parts[1] * 100 + parts[2]
}

module.exports = ({ config }) => ({
  ...config,
  version,
  android: {
    ...config.android,
    versionCode: toVersionCode(version),
  },
})
