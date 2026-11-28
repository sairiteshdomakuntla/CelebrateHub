import { useCallback } from "react";
import { Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";
import * as Crypto from "expo-crypto";

// Ensure any in-progress auth browser completes cleanly
WebBrowser.maybeCompleteAuthSession();

const WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ||
  "127642411779-ng754lgtd6qt17dvov7s0bra9iuttglg.apps.googleusercontent.com";
const IOS_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ||
  "127642411779-0n421d0trlmpugn0ft5illjauujpump0.apps.googleusercontent.com";

// RFC 7636 PKCE helpers
function generateCodeVerifier(length = 64): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~";
  let result = "";
  const randomBytes = Crypto.getRandomValues(new Uint8Array(length));
  for (let i = 0; i < length; i++) {
    result += chars[randomBytes[i] % chars.length];
  }
  return result;
}

async function generateCodeChallenge(verifier: string): Promise<string> {
  const digest = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, verifier, {
    encoding: Crypto.CryptoEncoding.BASE64,
  });
  return digest.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function getQueryParam(url: string, key: string): string | null {
  try {
    const queryIndex = url.indexOf("?");
    if (queryIndex === -1) return null;
    const query = url.substring(queryIndex + 1).split("#")[0];
    return new URLSearchParams(query).get(key);
  } catch {
    return null;
  }
}

export class GoogleAuthCancelled extends Error {
  constructor() {
    super("Google sign-in was cancelled");
  }
}

/**
 * Google OAuth (Authorization Code + PKCE).
 *
 * iOS / Android → iOS client ID + reversed-client-ID redirect scheme.
 * Web           → Web client ID + window origin.
 *
 * `promptAsync` resolves with the Google ID token, or throws
 * `GoogleAuthCancelled` when the user closes the browser.
 */
export function useGoogleAuth() {
  const promptAsync = useCallback(async (): Promise<string> => {
    const isWeb = Platform.OS === "web";
    const clientId = isWeb ? WEB_CLIENT_ID : IOS_CLIENT_ID || WEB_CLIENT_ID;

    let redirectUri: string;
    if (isWeb) {
      redirectUri = typeof window !== "undefined" ? window.location.origin : "http://localhost:8081";
    } else {
      const prefix = IOS_CLIENT_ID.replace(".apps.googleusercontent.com", "");
      redirectUri = `com.googleusercontent.apps.${prefix}:/oauthredirect`;
    }

    const codeVerifier = generateCodeVerifier();
    const codeChallenge = await generateCodeChallenge(codeVerifier);

    const authUrl =
      `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(clientId)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=code` +
      `&code_challenge=${encodeURIComponent(codeChallenge)}` +
      `&code_challenge_method=S256` +
      `&scope=${encodeURIComponent("openid email profile")}` +
      `&prompt=select_account`;

    const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectUri);

    if (result.type !== "success" || !result.url) {
      throw new GoogleAuthCancelled();
    }

    const oauthError = getQueryParam(result.url, "error");
    if (oauthError === "access_denied") throw new GoogleAuthCancelled();
    if (oauthError) throw new Error("Google sign-in failed. Please try again.");

    const code = getQueryParam(result.url, "code");
    if (!code) throw new Error("Google didn't return a sign-in code. Please try again.");

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: codeVerifier,
      }).toString(),
    });

    const tokenData = await tokenRes.json();
    if (tokenData.error) {
      throw new Error(tokenData.error_description || "Google sign-in failed. Please try again.");
    }
    if (!tokenData.id_token) {
      throw new Error("Google sign-in failed. Please try again.");
    }
    return tokenData.id_token as string;
  }, []);

  return { isReady: true, promptAsync };
}
