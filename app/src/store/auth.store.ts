import { create } from "zustand";
import {
  authApi,
  type AuthResponse,
  type AuthUser,
  type BecomeProviderPayload,
  type LoginPayload,
  type RegisterPayload,
  type RegisterProviderPayload,
} from "../lib/auth.api";
import {
  storeTokens,
  clearTokens,
  getAccessToken,
  getRefreshToken,
  storeUserProfile,
  getStoredUserProfile,
  clearStoredUserProfile,
  setSessionExpiredHandler,
} from "../lib/api";

export type OnboardingIntent = "customer" | "provider" | null;

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  isLoading: boolean;
  isInitialized: boolean;

  /**
   * True right after a brand-new account is created (email, phone or Google).
   * The root guard sends the user to the onboarding screen to choose between
   * planning events and offering services before they reach the dashboard.
   */
  needsOnboarding: boolean;
  /** What the user said they wanted before signing up (e.g. "List your business") */
  onboardingIntent: OnboardingIntent;

  initialize: () => Promise<void>;
  setOnboardingIntent: (intent: OnboardingIntent) => void;
  completeOnboarding: () => void;
  login: (payload: LoginPayload) => Promise<AuthUser>;
  googleSignIn: (idToken: string) => Promise<{ user: AuthUser; isNewUser: boolean }>;
  register: (payload: RegisterPayload) => Promise<AuthUser>;
  registerProvider: (payload: RegisterProviderPayload) => Promise<AuthUser>;
  becomeProvider: (payload: BecomeProviderPayload) => Promise<AuthUser>;
  logout: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

export const useAuthStore = create<AuthState>((set, get) => {
  // Session can no longer be refreshed → send the user back to sign-in
  setSessionExpiredHandler(() => {
    void clearStoredUserProfile();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      needsOnboarding: false,
      onboardingIntent: null,
    });
  });

  async function applySession(result: AuthResponse, extra: Partial<AuthState> = {}) {
    await storeTokens(result.accessToken, result.refreshToken);
    await storeUserProfile(result.user);
    set({
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      isLoading: false,
      ...extra,
    });
  }

  async function run<T>(fn: () => Promise<T>): Promise<T> {
    set({ isLoading: true });
    try {
      return await fn();
    } catch (err) {
      set({ isLoading: false });
      throw err;
    }
  }

  return {
    user: null,
    accessToken: null,
    refreshToken: null,
    isLoading: false,
    isInitialized: false,
    needsOnboarding: false,
    onboardingIntent: null,

    // Called once on app boot: restores tokens AND the last known profile so
    // the right role renders on the first frame.
    initialize: async () => {
      try {
        const accessToken = await getAccessToken();
        const refreshToken = await getRefreshToken();
        if (accessToken && refreshToken) {
          const user = await getStoredUserProfile<AuthUser>();
          set({ accessToken, refreshToken, user, isInitialized: true });
        } else {
          set({ user: null, isInitialized: true });
        }
      } catch {
        set({ isInitialized: true });
      }
    },

    setOnboardingIntent: (intent) => set({ onboardingIntent: intent }),
    completeOnboarding: () => set({ needsOnboarding: false, onboardingIntent: null }),

    login: (payload) =>
      run(async () => {
        const result = await authApi.login(payload);
        await applySession(result, { needsOnboarding: false });
        return result.user;
      }),

    googleSignIn: (idToken) =>
      run(async () => {
        const result = await authApi.googleSignIn(idToken);
        const isNewUser = !!result.isNewUser;
        await applySession(result, { needsOnboarding: isNewUser });
        return { user: result.user, isNewUser };
      }),

    register: (payload) =>
      run(async () => {
        const result = await authApi.register(payload);
        await applySession(result, { needsOnboarding: true });
        return result.user;
      }),

    registerProvider: (payload) =>
      run(async () => {
        const result = await authApi.registerProvider(payload);
        await applySession(result, { needsOnboarding: false });
        return result.user;
      }),

    becomeProvider: (payload) =>
      run(async () => {
        const result = await authApi.becomeProvider(payload);
        await applySession(result);
        return result.user;
      }),

    logout: async () => {
      const rt = get().refreshToken;
      try {
        if (rt) await authApi.logout(rt);
      } catch {
        // Server-side revoke is best effort; always clear locally.
      } finally {
        await clearTokens();
        await clearStoredUserProfile();
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          needsOnboarding: false,
          onboardingIntent: null,
        });
      }
    },

    setUser: (user) => {
      set({ user });
      if (user) void storeUserProfile(user);
    },
  };
});
