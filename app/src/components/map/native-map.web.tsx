// react-native-maps has no web implementation. The web build shows a simple
// placeholder instead of the map; address search still works.
import React from "react";
import { View, Text } from "react-native";

export type Region = { latitude: number; longitude: number; latitudeDelta: number; longitudeDelta: number };
export type MapPressEvent = { nativeEvent: { coordinate: { latitude: number; longitude: number } } };
export type MarkerDragStartEndEvent = MapPressEvent;

export const PROVIDER_GOOGLE = undefined;
export const MAPS_SUPPORTED = false;

export const MapView = React.forwardRef<any, any>(function MapView({ style }, _ref) {
  return (
    <View style={[style, { alignItems: "center", justifyContent: "center", backgroundColor: "#F1EFEB" }]}>
      <Text style={{ color: "#5F5C66", fontSize: 12 }}>The map is available in the mobile app</Text>
    </View>
  );
});

export function Marker() {
  return null;
}

export function Circle() {
  return null;
}
