import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(dirname, "src"),
      "react-native": path.resolve(dirname, "src/test/react-native-mock.tsx"),
      "@expo/vector-icons": path.resolve(dirname, "src/test/expo-vector-icons-stub.tsx"),
      "expo-router": path.resolve(dirname, "src/test/expo-router-stub.ts"),
    },
  },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    restoreMocks: true,
    clearMocks: true,
  },
});
