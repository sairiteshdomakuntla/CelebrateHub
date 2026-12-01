import React from "react";
import { View, Text, TouchableOpacity, Linking, Platform, Share } from "react-native";
import { MapView, Marker, PROVIDER_GOOGLE } from "./native-map";
import { AppIcon } from "@/components/ui/pro-icon";

interface VenueMapCardProps {
  location: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  eventTitle?: string;
  onEditPress?: () => void;
  canEdit?: boolean;
}

export function VenueMapCard({
  location,
  latitude,
  longitude,
  eventTitle = "Celebration Venue",
  onEditPress,
  canEdit = false,
}: VenueMapCardProps) {
  const latNum = latitude ? parseFloat(String(latitude)) : null;
  const lngNum = longitude ? parseFloat(String(longitude)) : null;

  const hasCoords = latNum !== null && lngNum !== null && !isNaN(latNum) && !isNaN(lngNum);

  const handleOpenDirections = () => {
    if (hasCoords) {
      const url = Platform.select({
        ios: `maps:0,0?q=${encodeURIComponent(location)}@${latNum},${lngNum}`,
        default: `https://www.google.com/maps/dir/?api=1&destination=${latNum},${lngNum}`,
      });
      Linking.openURL(url);
    } else {
      const url = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;
      Linking.openURL(url);
    }
  };

  const handleShareLocation = async () => {
    try {
      const mapsUrl = hasCoords
        ? `https://www.google.com/maps/search/?api=1&query=${latNum},${lngNum}`
        : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(location)}`;

      const message = `📍 Venue for ${eventTitle}:\n${location}\n\nGoogle Maps Navigation:\n${mapsUrl}`;

      if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title: eventTitle, text: message, url: mapsUrl });
      } else {
        await Share.share({ message });
      }
    } catch {
      // user cancelled or share unsupported
    }
  };

  return (
    <View className="bg-[#FFFFFF] border border-[#E6E3DD] rounded-2xl overflow-hidden mb-4">
      {/* Map Header */}
      <View className="p-4 pb-3 flex-row items-center justify-between">
        <View className="flex-row items-center gap-2.5 flex-1 pr-2">
          <View className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]">
            <AppIcon name="map-pin" size={15} color="#D23A5F" />
          </View>
          <View className="flex-1">
            <Text className="text-ink text-[14px] font-bold" numberOfLines={1}>
              {location}
            </Text>
            <Text className="text-[#5F5C66] text-[12px]">Venue</Text>
          </View>
        </View>

        {canEdit && onEditPress && (
          <TouchableOpacity
            onPress={onEditPress}
            className="px-2.5 py-1.5 rounded-lg bg-[#F1EFEB] border border-[#E6E3DD] flex-row items-center gap-1 active:opacity-80"
          >
            <AppIcon name="edit-2" size={11} color="#D23A5F" />
            <Text className="text-[#D23A5F] text-[12px] font-bold">Change venue</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Visual Map Canvas / Preview */}
      <View className="w-full h-40 bg-[#F6F5F2] relative overflow-hidden border-y border-[#E6E3DD]">
        {hasCoords ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={onEditPress || handleOpenDirections}
            className="w-full h-full relative"
          >
            <View pointerEvents="none" style={{ width: "100%", height: "100%" }}>
              <MapView
                style={{ flex: 1 }}
                provider={Platform.OS === "android" ? PROVIDER_GOOGLE : undefined}
                liteMode
                initialRegion={{ latitude: latNum!, longitude: lngNum!, latitudeDelta: 0.012, longitudeDelta: 0.012 }}
                scrollEnabled={false}
                zoomEnabled={false}
                rotateEnabled={false}
                pitchEnabled={false}
                toolbarEnabled={false}
              >
                <Marker coordinate={{ latitude: latNum!, longitude: lngNum! }} pinColor="#D23A5F" />
              </MapView>
            </View>
            {/* Overlay hint */}
            <View className="absolute top-2.5 right-2.5 bg-[#F6F5F2]/90 px-2.5 py-1 rounded-full border border-[#E6E3DD] flex-row items-center gap-1">
              <AppIcon name="check-circle" size={10} color="#1E7F55" />
              <Text className="text-ink text-[12px] font-semibold">Pinned</Text>
            </View>
          </TouchableOpacity>
        ) : (
          <View className="w-full h-full items-center justify-center relative bg-[#F6F5F2]">
            {/* Subtle grid background */}
            <View className="absolute inset-0 opacity-10">
              <View className="flex-1 flex-row">
                {[...Array(8)].map((_, i) => (
                  <View key={i} className="flex-1 border-r border-[#D23A5F]/30" />
                ))}
              </View>
            </View>

            {/* Center Target Marker */}
            <View className="items-center z-10">
              <View className="w-10 h-10 rounded-full bg-[#F1EFEB] items-center justify-center border-2 border-[#D23A5F]">
                <AppIcon name="map-pin" size={18} color="#A86E00" />
              </View>
              <View className="w-2.5 h-1 rounded-full bg-black/40 mt-1" />
            </View>
          </View>
        )}

        {/* Floating coordinates badge */}
        {hasCoords && (
          <View className="absolute bottom-2.5 left-3 bg-[#F6F5F2]/90 px-2.5 py-1 rounded-full border border-[#E6E3DD] flex-row items-center gap-1">
            <AppIcon name="compass" size={11} color="#1E7F55" />
            <Text className="text-[#1E7F55] text-[12px] font-mono font-bold">
              {latNum.toFixed(4)}, {lngNum.toFixed(4)}
            </Text>
          </View>
        )}

        <View className="absolute bottom-2.5 right-3 bg-[#F6F5F2]/90 px-2.5 py-1 rounded-full border border-[#E6E3DD]">
          <Text className="text-[#5F5C66] text-[12px] font-medium">On Google Maps</Text>
        </View>
      </View>

      {/* Action Footer */}
      <View className="p-3 bg-[#FFFFFF] border-t border-[#E6E3DD] flex-row gap-2">
        <TouchableOpacity
          onPress={handleOpenDirections}
          className="flex-1 py-2.5 rounded-xl bg-[#D23A5F] flex-row items-center justify-center gap-1.5 active:opacity-90"
        >
          <AppIcon name="navigation" size={14} color="#FFFFFF" />
          <Text className="text-white text-[12px] font-bold">Directions</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={handleShareLocation}
          className="px-3.5 py-2.5 rounded-xl bg-[#F1EFEB] border border-[#E6E3DD] flex-row items-center justify-center gap-1.5 active:opacity-90"
        >
          <AppIcon name="share-2" size={13} color="#5F5C66" />
          <Text className="text-ink text-[12px] font-medium">Share</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}
