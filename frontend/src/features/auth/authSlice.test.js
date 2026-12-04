import { describe, expect, it } from "vitest";
import authReducer, { restoreSession } from "./authSlice";

describe("auth session restoration", () => {
  it("initializes as signed out when there is no existing cookie session", () => {
    const state = authReducer(
      { user: null, initialized: false, status: "loading", error: null },
      restoreSession.fulfilled(null)
    );

    expect(state).toMatchObject({
      user: null,
      initialized: true,
      status: "unauthenticated",
      error: null,
    });
  });

  it("restores the authenticated user returned by the current-user endpoint", () => {
    const user = { id: "agent-1", name: "Riya Agent", email: "riya@example.com" };
    const state = authReducer(
      { user: null, initialized: false, status: "loading", error: null },
      restoreSession.fulfilled(user)
    );

    expect(state).toMatchObject({
      user,
      initialized: true,
      status: "authenticated",
      error: null,
    });
  });
});
