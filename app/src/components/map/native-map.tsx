// Native map (Google Maps SDK on Android, Apple Maps on iOS).
// The Android key comes from GOOGLE_MAPS_ANDROID_API_KEY via app.config.js.
export { default as MapView, Marker, Circle, PROVIDER_GOOGLE } from "react-native-maps";
export type { Region, MapPressEvent, MarkerDragStartEndEvent } from "react-native-maps";
export const MAPS_SUPPORTED = true;
