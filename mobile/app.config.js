module.exports = ({ config }) => {
  const arm64Only = process.env.SPANGLISH_ARM64_ONLY === '1';
  const appVariant = process.env.APP_VARIANT || 'production';
  const isDevelopment = appVariant === 'development';
  const isPreview = appVariant === 'preview';
  const variantName = isDevelopment ? 'Dev' : isPreview ? 'Preview' : '';
  const variantScheme = isDevelopment ? 'spanglish-dev' : isPreview ? 'spanglish-preview' : config.scheme;
  const identifierSuffix = isDevelopment ? '.dev' : isPreview ? '.preview' : '';

  return {
    ...config,
    extra: {
      ...config.extra,
      releaseCommit: process.env.EAS_BUILD_GIT_COMMIT_HASH || process.env.EXPO_PUBLIC_RELEASE_COMMIT || '',
    },
    ...(variantName ? { name: `${config.name} ${variantName}` } : {}),
    ...(variantScheme ? { scheme: variantScheme } : {}),
    android: {
      ...config.android,
      // Google delivers the server's reminders (2026-12-30). The file has no app for the
      // development build, which would then fail to compile. It holds no secret.
      ...(isDevelopment ? {} : { googleServicesFile: './google-services.json' }),
      ...(identifierSuffix ? { package: `${config.android.package}${identifierSuffix}` } : {}),
    },
    ios: {
      ...config.ios,
      ...(identifierSuffix ? { bundleIdentifier: `${config.ios.bundleIdentifier}${identifierSuffix}` } : {}),
    },
    plugins: [
      ...(config.plugins || []),
      'expo-video',
      'expo-secure-store',
      '@clerk/expo',
      '@sentry/react-native',
      // The dictation camera is optional hardware, so Play keeps camera-less devices (2026-12-07).
      './plugins/withOptionalCamera',
      [
        'expo-build-properties',
        {
          android: {
            ...(arm64Only ? { buildArchs: ['arm64-v8a'] } : {}),
            enableMinifyInReleaseBuilds: true,
            enableShrinkResourcesInReleaseBuilds: true,
            // Clerk keeps Expo's Kotlin stdlib; kotlinx.io carries this binary-only
            // Kotlin 2.3 compiler annotation. It is not needed at runtime.
            extraProguardRules: '-dontwarn kotlin.MustUseReturnValues',
          },
        },
      ],
    ],
  };
};
