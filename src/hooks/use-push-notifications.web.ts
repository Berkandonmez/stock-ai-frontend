import { useEffect } from "react";
import { useAuth } from "./use-auth";
import { listenForeground, restoreWebPush } from "../notifications/web-push";

export function usePushNotifications(): void {
  const { user } = useAuth();
  useEffect(() => {
    if (!user) return;
    let active = true;
    let cleanup = () => {};
    void restoreWebPush(user.id).then(() => listenForeground(user.id, () => active))
      .then(unsubscribe => { if (active) cleanup = unsubscribe; else unsubscribe(); })
      .catch(() => {});
    return () => { active = false; cleanup(); };
  }, [user]);
}
