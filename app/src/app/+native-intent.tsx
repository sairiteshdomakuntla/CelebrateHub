export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string | null {
  try {
    // Ignore OAuth redirect URLs so Expo Router stays on the active auth screen
    // while WebBrowser.openAuthSessionAsync completes the token exchange.
    if (path.includes("oauthredirect")) {
      return null;
    }
    // Same for the Razorpay return link: the Plans screen reads it from
    // openAuthSessionAsync and verifies the payment, so don't navigate.
    if (path.includes("payment-success")) {
      return null;
    }
    return path;
  } catch {
    return "/";
  }
}
