/**
 * @format
 */

import { AppRegistry } from 'react-native';
import { enableScreens } from 'react-native-screens'; // ✅ ADD THIS
import App from './App';
import { name as appName } from './app.json';

enableScreens(); // ✅ VERY IMPORTANT

AppRegistry.registerComponent(appName, () => App);
