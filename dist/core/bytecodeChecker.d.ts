import type { ContractConfig, CheckResult, ContractInfo } from '../types.js';
export declare class BytecodeChecker {
    private hre;
    private addressData;
    constructor(hre: any, addressData: ContractConfig);
    /**
     * 获取链上合约的bytecode
     */
    getOnchainBytecode(address: string, network: string): Promise<string>;
    /**
     * 获取本地编译的bytecode（使用deployedBytecode）
     */
    getLocalBytecode(contractName: string): Promise<{
        bytecode: string;
        abi: any;
    }>;
    /**
     * 检查是否是constructor参数差异（主要是immutable变量）
     */
    checkConstructorParamsDifference(onchainCode: string, localCode: string, abi?: any): any;
    /**
     * 基于ABI的智能分析
     */
    smartAnalyzeWithABI(onchainCode: string, localCode: string, abi: any): any;
    /**
     * 检测immutable变量
     */
    detectImmutableVariables(onchainCode: string, localCode: string): any;
    /**
     * 检测constructor参数
     */
    detectConstructorParams(onchainCode: string, localCode: string, constructor: any): any;
    /**
     * 去重参数：按顺序匹配参数
     */
    deduplicateParams(allMatches: any[], params: any[]): any[];
    /**
     * 查找地址参数
     */
    findAddressParams(onchainCode: string, localCode: string, param: any): any[];
    /**
     * 查找数值参数
     */
    findUintParams(onchainCode: string, localCode: string, param: any): any[];
    /**
     * 回退分析方法
     */
    fallbackAnalyze(onchainCode: string, localCode: string): any;
    /**
     * 标准化bytecode（移除metadata）
     */
    normalizeBytecode(bytecode: string): string;
    /**
     * 比较两个bytecode
     */
    compareBytecode(onchainBytecode: string, localBytecode: string, abi?: any): any;
    /**
     * 检查单个合约
     */
    checkContract(contractInfo: ContractInfo): Promise<CheckResult>;
    /**
     * 检查指定网络的合约
     */
    checkNetworkContracts(networkName: string): Promise<CheckResult[]>;
    /**
     * 检查指定合约（跨所有网络）
     */
    checkSpecificContract(contractName: string): Promise<CheckResult[]>;
    /**
     * 检查所有合约
     */
    checkAllContracts(): Promise<CheckResult[]>;
    /**
     * 生成以network为key，contractName为二级key的结果结构
     */
    generateNetworkContractResults(results: CheckResult[]): any;
}
//# sourceMappingURL=bytecodeChecker.d.ts.map