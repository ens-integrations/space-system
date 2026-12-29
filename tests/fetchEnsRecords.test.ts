import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { fetchEnsRecords } from "@/common/data/api/token/fetchEnsRecords";
import { mainnetChainClient } from "@/constants/mainnetChainClient";

vi.mock("@/constants/mainnetChainClient", () => ({
  mainnetChainClient: { getEnsName: vi.fn(), getEnsText: vi.fn(), readContract: vi.fn() },
}));

const client = vi.mocked(mainnetChainClient);
const address = "0x000000000000000000000000000000000000aaaa";
const after = <T>(ms: number, value: T) =>
  new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));

describe("fetchEnsRecords", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.resetAllMocks();
  });

  it("keeps the name and gives up on slow records within 10 seconds", async () => {
    client.getEnsName.mockImplementation(() => after(4900, "example.eth"));
    client.getEnsText.mockImplementation(({ key }) =>
      key === "avatar" ? after(4900, "eip155:1/erc721:0x000000000000000000000000000000000000bbbb/1") : after(100, key),
    );
    client.readContract.mockImplementation(() => new Promise(() => {}));

    const start = Date.now();
    const lookup = fetchEnsRecords([address]).then((records) => ({ records, ms: Date.now() - start }));
    await vi.advanceTimersByTimeAsync(20000);

    const { records, ms } = await lookup;
    expect(records).toEqual([
      { address, name: "example.eth", avatar: null, twitter: "com.twitter", github: "com.github" },
    ]);
    expect(ms).toBeLessThanOrEqual(10000);
  });

  it("leaves out malformed addresses and addresses whose lookup fails", async () => {
    client.getEnsName.mockRejectedValue(new Error("HTTP 429"));

    await expect(fetchEnsRecords([address, "not-an-address"])).resolves.toEqual([]);
    expect(client.getEnsName).toHaveBeenCalledTimes(1);
  });
});
