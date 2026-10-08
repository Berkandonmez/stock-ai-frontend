import { useEffect } from "react";
import { Platform } from "react-native";

import * as Notifications from "expo-notifications";
import { router } from "expo-router";

import { registerDeviceToken } from "../api/client";
import { useAuth } from "./use-auth";
import { getAccessToken } from "../auth/session";


if (Platform.OS !== "web") {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldPlaySound: true,
      shouldSetBadge: false,
      shouldShowBanner: true,
      shouldShowList: true,
    }),
  });
}


async function registerAndroidDevice(userId: number, accessToken: string): Promise<void> {
  if (Platform.OS !== "android") {
    return;
  }

  await Notifications.setNotificationChannelAsync(
    "kap",
    {
      name: "KAP Bildirimleri",
      description: "Watchlist hisselerinin yeni KAP açıklamaları",
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: "#2563EB",
    }
  );

  const currentPermissions =
    await Notifications.getPermissionsAsync();

  let permissionStatus = currentPermissions.status;

  if (permissionStatus !== "granted") {
    const requestedPermissions =
      await Notifications.requestPermissionsAsync();

    permissionStatus = requestedPermissions.status;
  }

  if (permissionStatus !== "granted") {
    console.warn("Bildirim izni verilmedi.");
    return;
  }

  const devicePushToken =
    await Notifications.getDevicePushTokenAsync();

  if (typeof devicePushToken.data !== "string") {
    throw new Error("Android FCM tokenı alınamadı.");
  }

  if (getAccessToken() !== accessToken) return;
  await registerDeviceToken(
    userId,
    devicePushToken.data
  );

  console.info("FCM cihaz tokenı backend'e kaydedildi.");
}


function openNotificationTarget(
  notification: Notifications.Notification
): void {
  const data = notification.request.content.data;
  const rawIndex = String(data?.disclosure_index ?? "");
  const disclosureIndex = Number(rawIndex);

  if (
    /^\d+$/.test(rawIndex) &&
    Number.isSafeInteger(disclosureIndex) &&
    disclosureIndex > 0
  ) {
    router.push({
      pathname: "/kap/[disclosureIndex]",
      params: { disclosureIndex: String(disclosureIndex) },
    });
    return;
  }

  const symbol = data?.symbol;

  if (typeof symbol !== "string" || symbol.length === 0) {
    return;
  }

  router.push({
    pathname: "/stock/[symbol]",
    params: {
      symbol: symbol.toUpperCase(),
    },
  });
}


export function usePushNotifications(): void {
  const { session } = useAuth();
  useEffect(() => {
    if (!session) return;
    void registerAndroidDevice(session.user.id, session.access_token).catch(() => {
      console.warn("FCM cihaz kaydı tamamlanamadı.");
    });
  }, [session]);

  useEffect(() => {
    if (Platform.OS === "web") {
      return;
    }

    const lastResponse =
      Notifications.getLastNotificationResponse();

    if (lastResponse?.notification) {
      openNotificationTarget(
        lastResponse.notification
      );
    }

    const responseSubscription =
      Notifications.addNotificationResponseReceivedListener(
        (response) => {
          openNotificationTarget(
            response.notification
          );
        }
      );

    return () => {
      responseSubscription.remove();
    };
  }, []);
}
