import { normalize, parseAvatarRecord } from "viem/ens";
import { mainnetChainClient } from "@/constants/mainnetChainClient";
import { isAddress } from "./utils";

const ENS_LOOKUP_TIMEOUT_MS = 5000;

export type EnsRecord = {
  address: string;
  name: string;
  avatar: string | null;
  twitter: string | null;
  github: string | null;
};

// Offchain names are answered by third-party gateways, so bound each lookup
async function withTimeout<T>(lookup: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("ENS lookup timed out")), ENS_LOOKUP_TIMEOUT_MS);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

const orNull = <T>(lookup: Promise<T>) => withTimeout(lookup).catch(() => null);

const getText = (name: string, key: string) => mainnetChainClient.getEnsText({ name, key });

async function getAvatar(name: string): Promise<string | null> {
  const avatar = await getText(name, "avatar");
  if (!avatar || /^(https?|data):/i.test(avatar)) return avatar;
  // ipfs://, ar:// and NFT (eip155:) avatars need resolving to an image URL
  return parseAvatarRecord(mainnetChainClient, { record: avatar });
}

async function fetchEnsRecord(address: string): Promise<EnsRecord | null> {
  const name = await withTimeout(mainnetChainClient.getEnsName({ address: address as `0x${string}` }));
  if (!name || normalize(name) !== name) return null;

  const [avatar, twitter, github] = await Promise.all([
    orNull(getAvatar(name)),
    orNull(getText(name, "com.twitter")),
    orNull(getText(name, "com.github")),
  ]);
  return { address, name, avatar, twitter, github };
}

/**
 * Looks up the primary ENS name, avatar and social records of each address
 * through the ENS Universal Resolver. Addresses without a primary name, or
 * whose lookup fails, are left out of the result.
 */
export async function fetchEnsRecords(addresses: string[]): Promise<EnsRecord[]> {
  // Lookups share a multicall, which a single malformed address would break
  const validAddresses = addresses.filter(isAddress);
  const results = await Promise.allSettled(validAddresses.map(fetchEnsRecord));

  const failed = results.filter((result) => result.status === "rejected");
  if (failed.length > 0) {
    // viem puts the RPC URL and the whole multicall at the end of its message
    const reason = String(failed[0].reason).split("\nURL:")[0];
    console.error(`ENS lookup failed for ${failed.length} of ${validAddresses.length} addresses: ${reason}`);
  }

  return results.flatMap((result) => (result.status === "fulfilled" && result.value ? [result.value] : []));
}
