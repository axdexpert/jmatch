import { createStore } from "@tanstack/react-store";

/** The last change that failed, for the page to show. Every mutation reports here through the mutation cache. */
export const failureStore = createStore<{ message: string | null }>({ message: null });
export const showFailure = (message: string | null) => failureStore.setState(() => ({ message }));

/** Server errors carry a message for people; anything else means the request never got through. */
export function errorMessage(error: unknown): string {
  if (typeof error === "object" && error !== null && !(error instanceof Error) && "message" in error && typeof error.message === "string")
    return error.message;
  return "The server can't be reached. Check your connection, then try again.";
}
