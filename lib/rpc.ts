import { BASE_SEPOLIA_RPC, rpcUrl } from "./chains";

type RpcSuccess<T> = { result: T };
type RpcFailure = { error: { message: string } };

export async function baseRpc<T>(chainId: number, method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(rpcUrl(chainId), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Base RPC HTTP ${response.status} on chain ${chainId}`);
  }
  const payload = (await response.json()) as RpcSuccess<T> | RpcFailure;
  if ("error" in payload && payload.error) {
    throw new Error(payload.error.message);
  }
  return (payload as RpcSuccess<T>).result;
}

export async function baseSepoliaRpc<T>(method: string, params: unknown[] = []): Promise<T> {
  return baseRpc<T>(84532, method, params);
}

export { BASE_SEPOLIA_RPC };
