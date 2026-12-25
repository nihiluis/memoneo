import { defineConfig } from "vitest/config"
import { fileURLToPath, URL } from "node:url"

export default defineConfig({
  resolve: {
    tsconfigPaths: true,
    alias: Object.fromEntries(
      ["react-native", "react-native-gesture-handler", "react-native-reanimated"].map(name => [
        name,
        fileURLToPath(new URL(`./test/mocks/${name}.ts`, import.meta.url)),
      ])
    ),
  },
  test: {
    server: {
      deps: {
        inline: true,
      },
    },
    globals: true,
    include: ["**/*.test.{ts,tsx}"],
  },
})
