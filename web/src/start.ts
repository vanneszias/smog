import { isNotFound, isRedirect } from "@tanstack/react-router";
import {
  createCsrfMiddleware,
  createMiddleware,
  createStart,
} from "@tanstack/react-start";
import { Refused } from "./features/refused";
import { logError } from "./log";

/** The browser gets every error of a server function. So hide what it should not see. */
const hideErrors = createMiddleware({ type: "function" }).server(
  async ({ next }) => {
    try {
      return await next();
    } catch (error) {
      if (
        error instanceof Refused ||
        error instanceof Response ||
        isRedirect(error) ||
        isNotFound(error)
      ) {
        throw error;
      }
      logError("[page] Failed to answer:", error);
      throw new Error("failed");
    }
  },
);

/** Refuses calls from other sites. */
const csrf = createCsrfMiddleware({
  filter: ({ handlerType }) => handlerType === "serverFn",
});

export const startInstance = createStart(() => ({
  requestMiddleware: [csrf],
  functionMiddleware: [hideErrors],
}));
