const { withEntitlementsPlist } = require('expo/config-plugins');

// Practice reminders are scheduled on the phone (2026-12-23). expo-notifications
// for Expo 57 always adds Apple's push entitlement, which this app does not use
// and which the signing profile would have to carry, so it is taken out again.
// Expo 58 has `enableRemoteNotifications: false` for this; drop this file then.
// Config changes run last-listed first, so app.config.js lists this plugin
// before expo-notifications.
module.exports = function withLocalNotificationsOnly(config) {
  return withEntitlementsPlist(config, (entitlements) => {
    delete entitlements.modResults['aps-environment'];
    return entitlements;
  });
};
