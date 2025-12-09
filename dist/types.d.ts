export interface ContractInfo {
    name: string;
    address: string;
    network: string;
}
export interface CheckResult {
    contract: string;
    contractName: string;
    network: string;
    address: string;
    matches: boolean;
    error: string | null;
    reason: string;
    onChainBytecodeLength: number;
    localBytecodeLength: number;
}
export interface NetworkConfig {
    [contractName: string]: string;
}
export interface ContractConfig {
    [network: string]: NetworkConfig;
}
export interface CheckOptions {
    contract?: string;
    network?: string;
    config?: string;
    output?: string;
}
export interface SyncOptions {
    proxy: string;
    contract: string;
    network?: string;
}
export interface ValidateOptions {
    proxy: string;
    old: string;
    new: string;
    network?: string;
    output?: string;
}
//# sourceMappingURL=types.d.ts.map