import { createPublicClient } from "viem";
import { mainnet } from "viem/chains";
import { mainnetHttp } from "./alchemyChainUrls";

export const mainnetChainClient = createPublicClient({
  chain: mainnet,
  transport: mainnetHttp,
  // Calldata bytes per multicall: large batches keep the request count, and so rate limiting, low
  batch: { multicall: { batchSize: 16384 } },
});
