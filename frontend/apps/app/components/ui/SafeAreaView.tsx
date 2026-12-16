import { SafeAreaView as RNSafeAreaView } from "react-native-safe-area-context"
import { withUniwind } from "uniwind"

// Uniwind only maps className on core components; wrap so bg-*/flex-* apply.
export const SafeAreaView = withUniwind(RNSafeAreaView)
