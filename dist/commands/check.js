import chalk from 'chalk';
import ora from 'ora';
import prompts from 'prompts';
import { findConfigFile, readConfigFile, saveReport, mergeReports } from '../utils/files.js';
import { printSummary, printProgress, printConfig } from '../utils/output.js';
import { BytecodeChecker } from '../core/bytecodeChecker.js';
import { isHardhatConfigImportError, detectAndFixWithPrompt, showManualFixGuide } from '../utils/configFixer.js';
import fs from 'fs-extra';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
/**
 * 执行字节码检查
 */
export async function checkBytecode(options) {
    const spinner = ora();
    try {
        // 1. 查找并读取配置文件
        spinner.start('正在查找配置文件...');
        const configPath = findConfigFile(options.config);
        const config = readConfigFile(configPath);
        spinner.succeed(`已加载配置文件: ${chalk.gray(configPath)}`);
        printConfig(config, configPath);
        // 2. 检查是否在 Hardhat 项目中
        const cwd = process.cwd();
        const hardhatConfigExists = fs.existsSync(path.join(cwd, 'hardhat.config.js')) ||
            fs.existsSync(path.join(cwd, 'hardhat.config.ts'));
        if (!hardhatConfigExists) {
            throw new Error('当前目录不是 Hardhat 项目，请在 Hardhat 项目根目录下运行此命令');
        }
        // 3. 动态加载 hardhat
        spinner.start('正在加载 Hardhat 环境...');
        let hre;
        try {
            // 尝试使用 require 加载（适用于大多数项目）
            hre = require('hardhat');
        }
        catch (requireError) {
            // 如果 require 失败，尝试使用 import（适用于 ES 模块项目）
            try {
                const hardhatModule = await import('hardhat');
                hre = hardhatModule.default || hardhatModule;
            }
            catch (importError) {
                // 检查是否是配置文件导入错误
                if (isHardhatConfigImportError(requireError)) {
                    spinner.fail('Hardhat 配置文件存在兼容性问题');
                    console.log(chalk.yellow('\n⚠️  检测到 hardhat.config.ts 导入问题\n'));
                    // 询问是否自动修复
                    const { shouldFix } = await prompts({
                        type: "confirm",
                        name: "shouldFix",
                        message: "是否自动修复此问题？",
                        initial: true
                    });
                    if (shouldFix) {
                        // 执行自动修复
                        const fixed = await detectAndFixWithPrompt();
                        if (fixed) {
                            console.log(chalk.blue('\n💡 配置已修复，请重新运行命令：'));
                            console.log(chalk.green('   npx evm-tool check\n'));
                            process.exit(0);
                        }
                    }
                    else {
                        // 显示手动修复指南
                        showManualFixGuide();
                    }
                    throw requireError;
                }
                // 两种方式都失败，抛出原始错误
                throw requireError;
            }
        }
        spinner.succeed('Hardhat 环境已加载');
        // 4. 编译项目
        spinner.start('正在编译项目...');
        try {
            await hre.run('compile', { quiet: true });
            spinner.succeed('项目编译完成');
        }
        catch (compileError) {
            spinner.warn('编译过程中出现警告，继续执行检查...');
            console.log(chalk.yellow(compileError.message));
        }
        // 5. 创建 checker 实例
        const checker = new BytecodeChecker(hre, config);
        // 6. 根据选项执行检查
        spinner.start('正在执行字节码检查...');
        let results = [];
        if (options.contract) {
            // 检查指定合约
            printProgress(`检查合约: ${chalk.cyan(options.contract)}`, 'info');
            results = await checker.checkSpecificContract(options.contract);
        }
        else if (options.network) {
            // 检查指定网络
            printProgress(`检查网络: ${chalk.cyan(options.network)}`, 'info');
            results = await checker.checkNetworkContracts(options.network);
        }
        else {
            // 检查所有合约
            printProgress('检查所有合约...', 'info');
            results = await checker.checkAllContracts();
        }
        spinner.succeed(`检查完成，共 ${results.length} 个合约`);
        // 7. 显示结果
        printSummary(results);
        // 8. 生成并保存报告
        const networkResults = checker.generateNetworkContractResults(results);
        // 读取现有报告（如果存在）
        const outputPath = options.output || path.join(cwd, 'bytecode-check-report.json');
        let existingReport = {};
        if (fs.existsSync(outputPath)) {
            try {
                existingReport = JSON.parse(fs.readFileSync(outputPath, 'utf-8'));
                printProgress('检测到现有报告，将进行增量更新', 'info');
            }
            catch (error) {
                printProgress('现有报告文件格式错误，将创建新文件', 'warning');
            }
        }
        // 合并报告
        const mergedReport = mergeReports(existingReport, networkResults);
        const reportPath = saveReport(mergedReport, options.output);
        printProgress(`报告已保存: ${chalk.gray(reportPath)}`, 'success');
        // 9. 显示更新统计
        displayUpdateStats(existingReport, networkResults);
        // 10. 返回结果（用于判断是否全部通过）
        const allPassed = results.every((r) => r.matches && !r.error);
        if (!allPassed) {
            process.exit(1);
        }
    }
    catch (error) {
        spinner.fail('检查失败');
        // 检测常见的 Hardhat 配置错误
        if (isHardhatConfigImportError(error)) {
            console.error(chalk.red('\n❌ Hardhat 配置文件导入错误\n'));
            console.error(chalk.yellow('问题：hardhat.config.ts 中的导入语句与当前环境不兼容。\n'));
            // 显示自动修复提示
            console.error(chalk.cyan('💡 快速解决：\n'));
            console.error(chalk.green('   npx evm-tool fix\n'));
            console.error(chalk.gray('或手动修复：'));
            console.error(chalk.gray('  将 hardhat.config.ts 中的：'));
            console.error(chalk.red('  import { HardhatUserConfig } from "hardhat/config"'));
            console.error(chalk.gray('  改为：'));
            console.error(chalk.green('  import type { HardhatUserConfig } from "hardhat/config"\n'));
            console.error(chalk.red('详细错误信息：'));
            console.error(chalk.gray(error.message));
        }
        else {
            console.error(chalk.red('\n错误:'), error.message);
            if (error.stack) {
                console.error(chalk.gray(error.stack));
            }
        }
        process.exit(1);
    }
}
/**
 * 显示更新统计
 */
function displayUpdateStats(existingReport, networkResults) {
    const existingKeys = Object.keys(existingReport);
    const newKeys = Object.keys(networkResults);
    const updatedNetworks = newKeys.filter(key => existingKeys.includes(key));
    const addedNetworks = newKeys.filter(key => !existingKeys.includes(key));
    const updatedContracts = [];
    const addedContracts = [];
    for (const [networkName, networkData] of Object.entries(networkResults)) {
        const existingNetworkData = existingReport[networkName] || {};
        const existingContractKeys = Object.keys(existingNetworkData);
        const newContractKeys = Object.keys(networkData);
        for (const contractName of newContractKeys) {
            if (existingContractKeys.includes(contractName)) {
                updatedContracts.push(`${networkName}.${contractName}`);
            }
            else {
                addedContracts.push(`${networkName}.${contractName}`);
            }
        }
    }
    console.log(chalk.cyan('\n更新统计:'));
    if (updatedNetworks.length > 0) {
        console.log(chalk.blue('  🔄 更新的网络:'), updatedNetworks.join(', '));
    }
    if (addedNetworks.length > 0) {
        console.log(chalk.green('  ➕ 新增的网络:'), addedNetworks.join(', '));
    }
    if (updatedContracts.length > 0) {
        console.log(chalk.blue('  🔄 更新的合约:'), updatedContracts.slice(0, 5).join(', ') +
            (updatedContracts.length > 5 ? ` 等 ${updatedContracts.length} 个` : ''));
    }
    if (addedContracts.length > 0) {
        console.log(chalk.green('  ➕ 新增的合约:'), addedContracts.slice(0, 5).join(', ') +
            (addedContracts.length > 5 ? ` 等 ${addedContracts.length} 个` : ''));
    }
    console.log();
}
//# sourceMappingURL=check.js.map