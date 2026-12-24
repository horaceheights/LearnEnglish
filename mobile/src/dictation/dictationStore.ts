import AsyncStorage from '@react-native-async-storage/async-storage';
import { createDictationPreference } from './dictationPreference';

export const dictationPreference = createDictationPreference(AsyncStorage);
