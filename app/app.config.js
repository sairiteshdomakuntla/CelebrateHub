// Extends app.json with values that come from the environment at build time.
// app.json can't read environment variables, so secrets/keys are injected here.
//
// GOOGLE_MAPS_ANDROID_API_KEY: Google Maps SDK for Android key. Restrict it in
// Google Cloud to "Android apps" → package com.celebratehub.app + the release
// signing certificate SHA-1.
module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    [
      "react-native-maps",
      {
        androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_ANDROID_API_KEY ?? "",
      },
    ],
  ],
});
