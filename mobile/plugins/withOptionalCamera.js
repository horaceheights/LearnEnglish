// The dictation photo (2026-12-03) asks for android.permission.CAMERA. Without a
// <uses-feature> entry Google Play treats a requested permission's hardware as
// required, and the 1.9.0 tester release (version code 20) dropped 457 devices
// without a camera: tablets, Chromebooks, car units and a TV. The camera is
// optional: those devices simply never see the dictation (2026-12-07).
const { withAndroidManifest } = require('expo/config-plugins');

const OPTIONAL_CAMERA_FEATURES = ['android.hardware.camera', 'android.hardware.camera.autofocus'];

function markCameraOptional(manifest) {
  const root = manifest.manifest;
  const features = (root['uses-feature'] = root['uses-feature'] || []);
  for (const name of OPTIONAL_CAMERA_FEATURES) {
    const existing = features.find(feature => feature.$ && feature.$['android:name'] === name);
    if (existing) existing.$['android:required'] = 'false';
    else features.push({ $: { 'android:name': name, 'android:required': 'false' } });
  }
  return manifest;
}

const withOptionalCamera = config => withAndroidManifest(config, mod => {
  mod.modResults = markCameraOptional(mod.modResults);
  return mod;
});

module.exports = withOptionalCamera;
module.exports.markCameraOptional = markCameraOptional;
module.exports.OPTIONAL_CAMERA_FEATURES = OPTIONAL_CAMERA_FEATURES;
