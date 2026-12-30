import AsyncStorage from '@react-native-async-storage/async-storage';

import { registerReminderPhone, removeReminderPhone } from '../api';
import { pushToken } from './reminders';
import { createServerReminders } from './serverReminders';

const TOKEN_WAIT_MS = 15000;

// Asked once per start: it needs the network, and Apple may never answer without it.
let token: Promise<string | null> | null = null;
function tokenOnce(): Promise<string | null> {
  if (!token) {
    const asked = Promise.race([
      pushToken(),
      new Promise<null>(resolve => { setTimeout(() => resolve(null), TOKEN_WAIT_MS); }),
    ]);
    token = asked;
    void asked.then(value => { if (!value) token = null; });
  }
  return token;
}

export const serverReminders = createServerReminders(
  AsyncStorage, { register: registerReminderPhone, remove: removeReminderPhone }, tokenOnce,
);
