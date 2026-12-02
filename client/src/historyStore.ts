import AsyncStorage from '@react-native-async-storage/async-storage';

import { createHistory } from './history';

/** The app's past scans: AsyncStorage on a phone, localStorage on the web. */
export const history = createHistory(AsyncStorage, {
  onError: (error) => console.warn('Past scans storage failed', error),
});
