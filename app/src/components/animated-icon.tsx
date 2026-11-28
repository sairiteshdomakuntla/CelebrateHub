import * as SplashScreen from 'expo-splash-screen';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

const DURATION = 500;

export function AnimatedSplashOverlay() {
  const [animate, setAnimate] = useState(false);
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const fadeOut = new Keyframe({
    0: { opacity: 1, transform: [{ scale: 1 }] },
    100: { opacity: 0, transform: [{ scale: 0.98 }], easing: Easing.out(Easing.quad) },
  });

  const brand = (
    <View style={styles.brandWrap}>
      <Image
        source={require('@/assets/images/splash-mark.png')}
        style={styles.logoImage}
        resizeMode="contain"
      />
    </View>
  );

  return animate ? (
    <Animated.View
      entering={fadeOut.duration(DURATION).withCallback((finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(setVisible, false);
        }
      })}
      style={styles.splashOverlay}>
      {brand}
    </Animated.View>
  ) : (
    <View
      onLayout={() => {
        SplashScreen.hideAsync().finally(() => {
          setAnimate(true);
        });
      }}
      style={styles.splashOverlay}>
      {brand}
    </View>
  );
}

export function AnimatedIcon() {
  return (
    <View style={styles.brandWrap}>
      <Image
        source={require('@/assets/images/app-icon.png')}
        style={styles.logoImage}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  brandWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImage: {
    width: 96,
    height: 96,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#F6F5F2',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});
