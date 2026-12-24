import { createPublicClient } from "viem";
import { mainnet } from "viem/chains";
import { mainnetHttp } from "./alchemyChainUrls";

export const mainnetChainClient = createPublicClient({
  chain: mainnet,
  transport: mainnetHttp,
  batch: { multicall: { batchSize: 4096 } },
});
