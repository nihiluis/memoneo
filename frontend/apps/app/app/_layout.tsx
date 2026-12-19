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
import { THEME_COLORS } from "@/constants/theme"
import { loadBackendUrls } from "@/lib/settings/urls"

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
  // Saved backend URLs must be known before any auth or sync request.
  const [urlsLoaded, setUrlsLoaded] = useState(false)
  const loaded = fontsLoaded && urlsLoaded

  useEffect(() => {
    void loadBackendUrls().then(() => setUrlsLoaded(true))
  }, [])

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
