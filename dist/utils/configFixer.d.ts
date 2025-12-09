/**
 * 检测 hardhat.config.ts 中的问题
 */
export declare function detectConfigIssues(configPath: any): Promise<{
    hasIssues: boolean;
    issues: any[];
}>;
/**
 * 查找 hardhat 配置文件
 */
export declare function findHardhatConfig(): string;
/**
 * 自动修复配置文件问题
 */
export declare function fixConfigIssues(configPath: any, silent?: boolean): Promise<boolean>;
/**
 * 检测并询问用户是否修复
 */
export declare function detectAndFixWithPrompt(): Promise<boolean>;
/**
 * 显示手动修复指南
 */
export declare function showManualFixGuide(): void;
/**
 * 检查是否是 hardhat config 导入错误
 */
export declare function isHardhatConfigImportError(error: any): any;
//# sourceMappingURL=configFixer.d.ts.map