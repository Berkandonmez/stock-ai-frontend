import { Platform } from "react-native";

const rawBaseUrl = process.env.EXPO_PUBLIC_API_BASE_URL;
const rawWebBaseUrl = process.env.EXPO_PUBLIC_WEB_API_BASE_URL;

const selectedBaseUrl =
  Platform.OS === "web"
    ? (rawWebBaseUrl ?? "http://127.0.0.1:8000")
    : (rawBaseUrl ?? "http://127.0.0.1:8000");

export const API_BASE_URL = selectedBaseUrl.replace(/\/$/, "");
