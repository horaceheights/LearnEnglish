import { requireOptionalNativeModule } from 'expo';
import { View, type ViewProps } from 'react-native';

// expo-linear-gradient is a native view. Builds made before it was added do not
// carry it, so the surface falls back to its first colour there instead of
// crashing an update.
const gradientInstalled = Boolean(requireOptionalNativeModule('ExpoLinearGradient'));

type Props = ViewProps & {
  /** Top-left to bottom-right. The first colour is also the flat fallback. */
  gradient: readonly [string, string];
};

export function GradientSurface({ gradient, style, ...rest }: Props) {
  if (!gradientInstalled) {
    return <View {...rest} style={[{ backgroundColor: gradient[0] }, style]} />;
  }
  const { LinearGradient } = require('expo-linear-gradient') as typeof import('expo-linear-gradient');
  return <LinearGradient {...rest} colors={gradient} end={{ x: 1, y: 1 }} start={{ x: 0, y: 0 }} style={style} />;
}
