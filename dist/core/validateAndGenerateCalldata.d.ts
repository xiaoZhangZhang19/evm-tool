/**
 * 验证升级合约的安全性并生成 upgradeToAndCall 的 calldata
 * 不执行实际的升级操作
 *
 * 支持两种升级模式：
 * 1. 同一合约升级：直接修改现有合约文件（如 CounterUUPS.sol），OLD 和 NEW 使用相同的合约名称
 * 2. 不同合约升级：从一个合约升级到另一个合约（如 CounterUUPS -> CounterUUPSV2）
 *
 * @param options - 验证选项
 */
export declare function validateAndGenerateCalldata(options: any): Promise<{
    proxyAddress: any;
    oldImplementation: any;
    newImplementation: any;
    calldata: any;
    outputFile: any;
    success: boolean;
}>;
//# sourceMappingURL=validateAndGenerateCalldata.d.ts.map