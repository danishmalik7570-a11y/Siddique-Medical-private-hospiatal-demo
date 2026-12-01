/**
 * Route guard imported by every authenticated HMS page.
 */

import { auth } from "./auth.js";
import { store } from "./store.js";

export async function guardPage({ requiredModule = null, requiredAction = "view" } = {}) {
  const token = store.getAccessToken();
  if (!token) {
    window.location.href = "/index.html";
    return null;
  }

  let user = store.getUser();
  try {
    user = await auth.syncProfile();
  } catch {
    store.clearSession();
    window.location.href = "/index.html";
    return null;
  }

  if (requiredModule && !store.hasPermission(requiredModule, requiredAction)) {
    window.location.href = "/dashboard.html?denied=1";
    return null;
  }

  return user;
}

