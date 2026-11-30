import axios from "axios";

/** Turns an API/network error into a sentence that is safe to show users. */
export function getErrorMessage(err: unknown, fallback = "Something went wrong. Please try again."): string {
  if (axios.isAxiosError(err)) {
    if (!err.response) {
      return err.code === "ECONNABORTED"
        ? "The server is taking too long to respond. Please try again."
        : "Can't reach CelebrateHub. Check your internet connection and try again.";
    }
    if (err.response.status === 429) return "Too many attempts. Please wait a few minutes and try again.";
    const msg = err.response.data?.message;
    if (typeof msg === "string" && msg.trim()) return msg;
    return fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
