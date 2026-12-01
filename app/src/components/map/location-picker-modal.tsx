import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  TextInput,
  ActivityIndicator,
  Alert,
  ScrollView,
  Platform,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
} from "react-native";
import * as Location from "expo-location";
import { AppIcon } from "@/components/ui/pro-icon";
import { MapView, Marker, Circle, PROVIDER_GOOGLE, MAPS_SUPPORTED, type Region } from "./native-map";
import { placesApi, newPlacesSession, type PlaceSuggestion } from "@/lib/places.api";

export interface LocationPickerResult {
  address: string;
  latitude: number;
  longitude: number;
  radiusKm?: number;
}

interface LocationPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (result: LocationPickerResult) => void;
  initialAddress?: string;
  initialLatitude?: number | null;
  initialLongitude?: number | null;
  initialRadiusKm?: number | null;
  mode?: "VENUE_PIN" | "SERVICE_RADIUS";
  title?: string;
}

const RADIUS_OPTIONS = [5, 10, 15, 25, 50, 100];

// Whole-of-India view used until the user picks a place
const INDIA_REGION: Region = { latitude: 21.5, longitude: 78.9, latitudeDelta: 22, longitudeDelta: 22 };

function regionFor(lat: number, lng: number, radiusKm?: number): Region {
  // Fit the service circle (with some margin) or zoom to street level for a venue
  const spanKm = radiusKm ? radiusKm * 2.6 : 1.6;
  const latDelta = spanKm / 111;
  const lngDelta = spanKm / (111 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
  return { latitude: lat, longitude: lng, latitudeDelta: latDelta, longitudeDelta: lngDelta };
}

function round6(n: number) {
  return Math.round(n * 1e6) / 1e6;
}

export function LocationPickerModal({
  visible,
  onClose,
  onSelect,
  initialAddress = "",
  initialLatitude = null,
  initialLongitude = null,
  initialRadiusKm = 25,
  mode = "VENUE_PIN",
  title,
}: LocationPickerModalProps) {
  const isRadius = mode === "SERVICE_RADIUS";

  const [address, setAddress] = useState(initialAddress);
  const [pin, setPin] = useState<{ latitude: number; longitude: number } | null>(
    initialLatitude != null && initialLongitude != null
      ? { latitude: Number(initialLatitude), longitude: Number(initialLongitude) }
      : null
  );
  const [radiusKm, setRadiusKm] = useState(initialRadiusKm || 25);

  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);

  const mapRef = useRef<any>(null);
  const sessionRef = useRef<string>(newPlacesSession());
  const searchSeq = useRef(0);

  const screenHeight = Dimensions.get("window").height;
  const sheetHeight = Math.min(Math.max(screenHeight * 0.9, 560), 800);

  // Reset each time the sheet opens
  const resetFromProps = useCallback(() => {
    const hasInitial =
      initialLatitude != null && initialLongitude != null && !isNaN(Number(initialLatitude)) && !isNaN(Number(initialLongitude));
    setAddress(initialAddress || "");
    setPin(hasInitial ? { latitude: Number(initialLatitude), longitude: Number(initialLongitude) } : null);
    setRadiusKm(initialRadiusKm || 25);
    setQuery("");
    setSuggestions([]);
    setSearchError(null);
    sessionRef.current = newPlacesSession();
  }, [initialAddress, initialLatitude, initialLongitude, initialRadiusKm]);

  const moveCamera = useCallback(
    (lat: number, lng: number, r?: number) => {
      mapRef.current?.animateToRegion?.(regionFor(lat, lng, isRadius ? r ?? radiusKm : undefined), 450);
    },
    [isRadius, radiusKm]
  );

  // Address label for a dropped/dragged pin
  const lookupAddress = useCallback(async (lat: number, lng: number) => {
    setIsGeocoding(true);
    try {
      const res = await placesApi.reverse(lat, lng);
      setAddress(res.address);
    } catch {
      setAddress((prev) => prev || `Pinned location (${lat.toFixed(5)}, ${lng.toFixed(5)})`);
    } finally {
      setIsGeocoding(false);
    }
  }, []);

  const placePin = useCallback(
    (lat: number, lng: number, opts: { lookup?: boolean; label?: string } = {}) => {
      const p = { latitude: round6(lat), longitude: round6(lng) };
      setPin(p);
      if (opts.label) setAddress(opts.label);
      if (opts.lookup) void lookupAddress(p.latitude, p.longitude);
    },
    [lookupAddress]
  );

  // Debounced autocomplete
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setSuggestions([]);
      setSearchError(null);
      return;
    }
    const seq = ++searchSeq.current;
    const t = setTimeout(async () => {
      setIsSearching(true);
      try {
        const list = await placesApi.autocomplete(q, sessionRef.current);
        if (seq !== searchSeq.current) return;
        setSuggestions(list);
        setSearchError(list.length === 0 ? "No places found. Try a nearby landmark or area name." : null);
      } catch (err: any) {
        if (seq !== searchSeq.current) return;
        setSuggestions([]);
        setSearchError(err?.response?.data?.message ?? "Search is unavailable. You can tap the map instead.");
      } finally {
        if (seq === searchSeq.current) setIsSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [query]);

  async function handleSelectSuggestion(s: PlaceSuggestion) {
    Keyboard.dismiss();
    setSuggestions([]);
    setQuery("");
    try {
      let lat = s.latitude;
      let lng = s.longitude;
      let label = [s.title, s.subtitle].filter(Boolean).join(", ");
      if (lat == null || lng == null) {
        setIsGeocoding(true);
        const d = await placesApi.details(s.placeId, sessionRef.current);
        lat = d.latitude;
        lng = d.longitude;
        label = d.address || label;
      }
      placePin(lat, lng, { label });
      moveCamera(lat, lng);
    } catch (err: any) {
      Alert.alert("Couldn't load place", err?.response?.data?.message ?? "Please try another result or tap the map.");
    } finally {
      setIsGeocoding(false);
      sessionRef.current = newPlacesSession(); // a selection ends the billing session
    }
  }

  async function handleLocateMe() {
    setIsLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Location access needed", "Allow location access in Settings, or search for the place instead.");
        return;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      placePin(pos.coords.latitude, pos.coords.longitude, { lookup: true });
      moveCamera(pos.coords.latitude, pos.coords.longitude);
    } catch {
      Alert.alert("Location", "Couldn't read your current location. Please search or tap the map.");
    } finally {
      setIsLocating(false);
    }
  }

  function handleRadiusChange(r: number) {
    setRadiusKm(r);
    if (pin) moveCamera(pin.latitude, pin.longitude, r);
  }

  function handleConfirm() {
    if (!pin) {
      Alert.alert(
        "Pin the location",
        isRadius
          ? "Search for your business area or tap the map to set where you're based."
          : "Search for the venue or tap the map to pin its exact location."
      );
      return;
    }
    if (!address.trim()) {
      Alert.alert("Address needed", "Please enter a name or address for this location.");
      return;
    }
    onSelect({
      address: address.trim(),
      latitude: pin.latitude,
      longitude: pin.longitude,
      ...(isRadius && { radiusKm }),
    });
    onClose();
  }

  const initialRegion = pin ? regionFor(pin.latitude, pin.longitude, isRadius ? radiusKm : undefined) : INDIA_REGION;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      statusBarTranslucent
      onRequestClose={onClose}
      onShow={resetFromProps}
    >
      <KeyboardAvoidingView behavior="padding" className="flex-1 bg-black/45 justify-end">
        <TouchableOpacity activeOpacity={1} onPress={onClose} className="flex-1" />

        <View
          style={{ height: sheetHeight }}
          className="bg-[#FFFFFF] rounded-t-3xl border-t border-[#E6E3DD] flex-col overflow-hidden"
        >
          <View className="items-center pt-2.5 pb-1">
            <View className="w-10 h-1.5 rounded-full bg-[#E6E3DD]" />
          </View>

          {/* Header */}
          <View className="px-5 pt-2 pb-3.5 border-b border-[#E6E3DD] flex-row items-center justify-between">
            <View className="flex-row items-center gap-3 flex-1 pr-2">
              <View className="w-10 h-10 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]">
                <AppIcon name="map-pin" size={18} color="#D23A5F" />
              </View>
              <View className="flex-1">
                <Text className="text-ink text-[16px] font-bold" numberOfLines={1}>
                  {title || (isRadius ? "Your service area" : "Event venue")}
                </Text>
                <Text className="text-[#5F5C66] text-[12px]" numberOfLines={1}>
                  {isRadius ? "Where you're based and how far you travel" : "Search, then fine-tune by dragging the pin"}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={onClose}
              accessibilityLabel="Close"
              className="w-8 h-8 rounded-full bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
            >
              <AppIcon name="x" size={16} color="#5F5C66" />
            </TouchableOpacity>
          </View>

          <ScrollView className="flex-1 px-5 pt-3" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* Search */}
            <View className="mb-3">
              <View className="flex-row items-center bg-[#F1EFEB] rounded-xl px-3 border border-[#E6E3DD] gap-2">
                <AppIcon name="search" size={15} color="#D23A5F" />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder={isRadius ? "Search your area, e.g. Kukatpally" : "Search venue, landmark or address"}
                  placeholderTextColor="#A4A1A9"
                  className="flex-1 py-3 text-ink text-[14px]"
                  returnKeyType="search"
                  autoCorrect={false}
                />
                {isSearching ? (
                  <ActivityIndicator size="small" color="#D23A5F" />
                ) : query.length > 0 ? (
                  <TouchableOpacity onPress={() => setQuery("")} className="p-1" accessibilityLabel="Clear search">
                    <AppIcon name="x" size={14} color="#5F5C66" />
                  </TouchableOpacity>
                ) : null}
              </View>

              {suggestions.length > 0 && (
                <View className="mt-1.5 bg-[#FFFFFF] border border-[#E6E3DD] rounded-xl overflow-hidden">
                  {suggestions.map((s) => (
                    <TouchableOpacity
                      key={s.placeId}
                      onPress={() => handleSelectSuggestion(s)}
                      className="px-3 py-2.5 border-b border-[#E6E3DD] flex-row items-start gap-2 active:bg-[#F1EFEB]"
                    >
                      <View className="pt-0.5">
                        <AppIcon name="map-pin" size={13} color="#D23A5F" />
                      </View>
                      <View className="flex-1">
                        <Text className="text-ink text-[13px] font-semibold" numberOfLines={1}>
                          {s.title}
                        </Text>
                        {!!s.subtitle && (
                          <Text className="text-[#5F5C66] text-[12px]" numberOfLines={1}>
                            {s.subtitle}
                          </Text>
                        )}
                      </View>
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              {!!searchError && suggestions.length === 0 && (
                <Text className="text-[#5F5C66] text-[12px] mt-1.5">{searchError}</Text>
              )}
            </View>

            {/* Map */}
            <View className="mb-3 rounded-2xl overflow-hidden border border-[#E6E3DD]">
              <View style={{ height: 280 }}>
                <MapView
                  ref={mapRef}
                  style={{ flex: 1 }}
                  provider={Platform.OS === "android" ? PROVIDER_GOOGLE : undefined}
                  initialRegion={initialRegion}
                  onPress={(e: any) => {
                    const c = e.nativeEvent.coordinate;
                    placePin(c.latitude, c.longitude, { lookup: true });
                  }}
                  toolbarEnabled={false}
                  showsUserLocation={false}
                >
                  {pin && (
                    <Marker
                      coordinate={pin}
                      draggable
                      pinColor="#D23A5F"
                      onDragEnd={(e: any) => {
                        const c = e.nativeEvent.coordinate;
                        placePin(c.latitude, c.longitude, { lookup: true });
                      }}
                    />
                  )}
                  {pin && isRadius && (
                    <Circle
                      center={pin}
                      radius={radiusKm * 1000}
                      strokeColor="rgba(210,58,95,0.8)"
                      fillColor="rgba(210,58,95,0.12)"
                      strokeWidth={2}
                    />
                  )}
                </MapView>

                {MAPS_SUPPORTED && (
                  <View className="absolute top-2.5 left-2.5 bg-[#FFFFFF]/95 px-3 py-1.5 rounded-full border border-[#E6E3DD] flex-row items-center gap-1.5">
                    <View className={`w-2 h-2 rounded-full ${pin ? "bg-[#1E7F55]" : "bg-[#A86E00]"}`} />
                    <Text className="text-ink text-[12px] font-semibold">
                      {pin ? "Drag the pin to adjust" : "Tap the map to drop a pin"}
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  onPress={handleLocateMe}
                  disabled={isLocating}
                  accessibilityLabel="Use my current location"
                  className="absolute bottom-2.5 right-2.5 bg-[#FFFFFF] px-3 py-2 rounded-full border border-[#E6E3DD] flex-row items-center gap-1.5"
                >
                  {isLocating ? (
                    <ActivityIndicator size="small" color="#D23A5F" />
                  ) : (
                    <AppIcon name="crosshair" size={13} color="#D23A5F" />
                  )}
                  <Text className="text-[#D23A5F] text-[12px] font-bold">My location</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Address label */}
            <View className="mb-3 bg-[#F1EFEB] rounded-xl p-3 border border-[#E6E3DD]">
              <View className="flex-row items-center gap-1.5 mb-1">
                <AppIcon name={pin ? "check-circle" : "alert-circle"} size={13} color={pin ? "#1E7F55" : "#A86E00"} />
                <Text className={`text-[12px] font-bold ${pin ? "text-[#1E7F55]" : "text-[#A86E00]"}`}>
                  {pin ? (isRadius ? "Business location" : "Venue address") : "No location pinned yet"}
                </Text>
              </View>
              {isGeocoding ? (
                <View className="flex-row items-center gap-2 py-1">
                  <ActivityIndicator size="small" color="#D23A5F" />
                  <Text className="text-[#5F5C66] text-[12px] italic">Finding the address…</Text>
                </View>
              ) : (
                <TextInput
                  value={address}
                  onChangeText={setAddress}
                  placeholder={pin ? "Add a name or address for this place" : "Search or tap the map above"}
                  placeholderTextColor="#A4A1A9"
                  multiline
                  editable={!!pin}
                  className="text-ink text-[13px] font-medium leading-5 py-1"
                />
              )}
              {pin && (
                <Text className="text-[#8E8B95] text-[11px] mt-1">
                  You can edit the name above (e.g. add the hall or floor). The pin sets the exact location.
                </Text>
              )}
            </View>

            {/* Travel radius (vendors) */}
            {isRadius && (
              <View className="mb-4 bg-[#F1EFEB] p-3.5 rounded-2xl border border-[#E6E3DD]">
                <View className="flex-row items-center justify-between mb-2">
                  <View className="flex-1 pr-2">
                    <Text className="text-ink text-[13px] font-bold">Travel radius</Text>
                    <Text className="text-[#5F5C66] text-[12px]">
                      {"You'll only get enquiries for venues within this distance"}
                    </Text>
                  </View>
                  <View className="bg-[#FFFFFF] px-3 py-1 rounded-full border border-[#E6E3DD]">
                    <Text className="text-ink text-[13px] font-bold">{radiusKm} km</Text>
                  </View>
                </View>
                <View className="flex-row gap-2 mt-1">
                  {RADIUS_OPTIONS.map((r) => (
                    <TouchableOpacity
                      key={r}
                      onPress={() => handleRadiusChange(r)}
                      className={`flex-1 py-2 rounded-xl items-center justify-center border ${
                        radiusKm === r ? "bg-[#18171C] border-[#18171C]" : "bg-[#FFFFFF] border-[#E6E3DD]"
                      }`}
                    >
                      <Text className={`text-[12px] font-bold ${radiusKm === r ? "text-white" : "text-[#5F5C66]"}`}>
                        {r}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}
          </ScrollView>

          {/* Footer */}
          <View className="border-t border-[#E6E3DD] bg-[#FFFFFF] px-4 pt-3 pb-6 flex-row gap-3">
            <TouchableOpacity
              onPress={onClose}
              className="flex-1 py-3.5 rounded-xl bg-[#F1EFEB] items-center justify-center border border-[#E6E3DD]"
            >
              <Text className="text-[#5F5C66] text-[13px] font-semibold">Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleConfirm}
              className={`flex-[2] py-3.5 rounded-xl items-center justify-center ${pin ? "bg-[#D23A5F]" : "bg-[#E6E3DD]"}`}
            >
              <Text className={`text-[13px] font-bold ${pin ? "text-white" : "text-[#5F5C66]"}`}>
                {isRadius ? "Confirm service area" : "Use this location"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
