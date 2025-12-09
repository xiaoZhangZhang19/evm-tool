/**
 * 同步链上合约状态到本地 .openzeppelin 网络文件
 *
 * 使用场景：
 * 当合约升级是通过 calldata 方式由其他人执行时，本地的 .openzeppelin 文件不会自动更新
 * 使用此脚本可以从链上读取最新状态并更新本地文件，确保下次升级验证时有正确的参考
 *
 * @param options - 同步选项
 */
export declare function syncNetworkFile(options: any): Promise<{
    proxyAddress: any;
    implementationAddress: any;
    layoutHash: string;
    networkFile: any;
    success: boolean;
}>;
//# sourceMappingURL=syncUpgradeJson.d.ts.map