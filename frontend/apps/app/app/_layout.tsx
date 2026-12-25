import { BottomSheetModalProvider } from "@gorhom/bottom-sheet"
import { useFonts } from "expo-font"
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router"
import * as SplashScreen from "expo-splash-screen"
import { StatusBar } from "expo-status-bar"
import * as SystemUI from "expo-system-ui"
import { useEffect, useState } from "react"
import { GestureHandlerRootView } from "react-native-gesture-handler"
import { KeyboardShell } from "@/components/ui/KeyboardShell"
import "react-native-reanimated"
import "@/global.css"

import { useColorScheme } from "@/hooks/useColorScheme"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import AuthProvider from "@/components/auth/AuthProvider"
import { SetupProvider } from "@/components/setup/SetupProvider"
import { useSetAtom } from "jotai"
import { THEME_COLORS } from "@/constants/theme"
import { hydrateLanguagePreferenceAtom, loadLanguagePreference } from "@/lib/i18n"
import { loadBackendUrls } from "@/lib/settings/urls"
import { loadThemePreference } from "@/lib/theme/preference"

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync()

const queryClient = new QueryClient()
export default function RootLayout() {
  const { colorScheme } = useColorScheme()
  const isDark = colorScheme === "dark"
  const themeColors = isDark ? THEME_COLORS.dark : THEME_COLORS.light
  const navigationTheme = isDark ? DarkTheme : DefaultTheme
  const [fontsLoaded] = useFonts({
    SpaceMono: require("../assets/fonts/SpaceMono-Regular.ttf"),
  })
  // Saved backend URLs, language, and theme must be known before rendering or making requests.
  const hydrateLanguage = useSetAtom(hydrateLanguagePreferenceAtom)
  const [startupLoaded, setStartupLoaded] = useState(false)
  const loaded = fontsLoaded && startupLoaded

  useEffect(() => {
    void Promise.all([
      loadBackendUrls(),
      loadLanguagePreference().then(hydrateLanguage),
      loadThemePreference(),
    ]).then(() => setStartupLoaded(true))
  }, [hydrateLanguage])

  useEffect(() => {
    if (loaded) {
      SplashScreen.hideAsync()
    }
  }, [loaded])

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(themeColors.background)
  }, [themeColors.background])

  if (!loaded) {
    return null
  }

  return (
    <GestureHandlerRootView
      style={{ backgroundColor: themeColors.background, flex: 1 }}
    >
      <ThemeProvider
        value={{
          ...navigationTheme,
          colors: {
            ...navigationTheme.colors,
            background: themeColors.background,
          },
        }}
      >
        <KeyboardShell>
          <QueryClientProvider client={queryClient}>
            <SetupProvider>
              <AuthProvider>
                <BottomSheetModalProvider>
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen name="auth/login" />
                    <Stack.Screen name="+not-found" />
                  </Stack>
                </BottomSheetModalProvider>
              </AuthProvider>
            </SetupProvider>
          </QueryClientProvider>
        </KeyboardShell>
        <StatusBar style={themeColors.statusBarStyle} />
      </ThemeProvider>
    </GestureHandlerRootView>
  )
}
