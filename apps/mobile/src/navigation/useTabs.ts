import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { useNavigation } from '@react-navigation/native';
import { TabParamList } from './types';

/** Returns the parent bottom-tab navigator so pushed screens can switch tabs. */
export function useTabs(): BottomTabNavigationProp<TabParamList> | undefined {
  const navigation = useNavigation();
  return navigation.getParent<BottomTabNavigationProp<TabParamList>>();
}
