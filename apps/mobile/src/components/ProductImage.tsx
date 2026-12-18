import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Image, StyleSheet, View, ViewStyle } from 'react-native';
import { colors, radius } from '../theme';

interface ProductImageProps {
  uri?: string | null;
  size?: number;
  height?: number;
  width?: number | string;
  rounded?: number;
  style?: ViewStyle;
  iconSize?: number;
}

/**
 * Product image with a calm placeholder. Many catalogue items have no photo yet,
 * so the fallback is the default look, not an error state.
 */
export function ProductImage({ uri, size = 64, height, width, rounded = radius.sm, style, iconSize }: ProductImageProps) {
  const [failed, setFailed] = useState(false);
  const w = width ?? size;
  const h = height ?? size;
  const showImage = !!uri && !failed;
  return (
    <View
      style={[
        styles.box,
        { width: w, height: h, borderRadius: rounded },
        style,
      ]}
    >
      {showImage ? (
        <Image
          source={{ uri: uri as string }}
          style={{ width: '100%', height: '100%' }}
          resizeMode="cover"
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Ionicons name="cube-outline" size={iconSize ?? Math.max(20, Math.round(Math.min(h, 180) * 0.36))} color={colors.navy} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    backgroundColor: colors.navySoft,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
