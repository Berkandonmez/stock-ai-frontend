import { Platform } from "react-native";

const rawBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
export const USE_WEB_COOKIE = Platform.OS === "web";

const selectedBaseUrl =
  Platform.OS === "web"
    ? "/api"
    : (rawBaseUrl ?? "http://127.0.0.1:8000");

export const API_BASE_URL = selectedBaseUrl.replace(/\/$/, "");
