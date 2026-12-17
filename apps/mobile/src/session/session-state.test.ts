import { QueryClient } from "@tanstack/react-query";
import { ApiError, SessionExpiredError } from "@/api/client";
import { isSignedOut } from "@/api/token-store";
import { onSessionError, sessionQueryKey } from "./session-state";

jest.mock("@/api/token-store", () => ({ isSignedOut: jest.fn() }));
jest.mock("@/i18n/language-store", () => ({ languageQueryKey: ["language"] }));
const signedOut = jest.mocked(isSignedOut);

const clients: QueryClient[] = [];
afterEach(() => clients.splice(0).forEach((client) => client.clear()));

function withCache(): QueryClient {
  const client = new QueryClient();
  clients.push(client);
  client.setQueryData(sessionQueryKey, "ready");
  client.setQueryData(["language"], "hi");
  client.setQueryData(["household"], { members: [] });
  return client;
}

describe("onSessionError", () => {
  it("opens the signed-out screen and drops the old account's data", async () => {
    signedOut.mockResolvedValue(true);
    const client = withCache();

    await onSessionError(client, new SessionExpiredError());

    expect(client.getQueryData(sessionQueryKey)).toBe("signed-out");
    expect(client.getQueryData(["household"])).toBeUndefined();
    expect(client.getQueryData(["language"])).toBe("hi");
  });

  it("ignores a session cleared on purpose (account deleted)", async () => {
    signedOut.mockResolvedValue(false);
    const client = withCache();

    await onSessionError(client, new SessionExpiredError());

    expect(client.getQueryData(sessionQueryKey)).toBe("ready");
    expect(client.getQueryData(["household"])).toBeDefined();
  });

  it("ignores every other error", async () => {
    signedOut.mockResolvedValue(true);
    const client = withCache();

    await onSessionError(client, new ApiError(500, "Server error"));

    expect(client.getQueryData(sessionQueryKey)).toBe("ready");
  });
});
