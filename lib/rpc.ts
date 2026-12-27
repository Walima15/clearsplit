import { BASE_SEPOLIA_RPC } from "./chains";

type RpcSuccess<T> = { result: T };
type RpcFailure = { error: { message: string } };

export async function baseSepoliaRpc<T>(method: string, params: unknown[] = []): Promise<T> {
  const response = await fetch(BASE_SEPOLIA_RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Base Sepolia RPC HTTP ${response.status}`);
  }
  const payload = (await response.json()) as RpcSuccess<T> | RpcFailure;
  if ("error" in payload && payload.error) {
    throw new Error(payload.error.message);
  }
  return (payload as RpcSuccess<T>).result;
}
