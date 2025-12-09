import chalk from 'chalk';
import ora from 'ora';
import { validateAndGenerateCalldata } from '../core/validateAndGenerateCalldata.js';
import fs from 'fs-extra';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
/**
 * 执行升级验证并生成 calldata
 */
export async function validateUpgrade(options) {
    const spinner = ora();
    try {
        // 1. 验证必需参数
        if (!options.proxy) {
            throw new Error('必须提供代理合约地址（--proxy）');
        }
        if (!options.old) {
            throw new Error('必须提供旧合约名称（--old）');
        }
        if (!options.new) {
            throw new Error('必须提供新合约名称（--new）');
        }
        // 2. 检查是否在 Hardhat 项目中
        const cwd = process.cwd();
        const hardhatConfigExists = fs.existsSync(path.join(cwd, 'hardhat.config.js')) ||
            fs.existsSync(path.join(cwd, 'hardhat.config.ts'));
        if (!hardhatConfigExists) {
            throw new Error('当前目录不是 Hardhat 项目，请在 Hardhat 项目根目录下运行此命令');
        }
        // 3. 如果指定了网络，在加载 Hardhat 之前设置环境变量
        if (options.network) {
            process.env.HARDHAT_NETWORK = options.network;
            spinner.info(`设置网络: ${chalk.cyan(options.network)}`);
        }
        // 4. 动态加载 hardhat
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
                throw requireError;
            }
        }
        spinner.succeed(`Hardhat 环境已加载 (网络: ${chalk.cyan(hre.network.name)})`);
        // 5. 执行验证
        console.log('');
        const result = await validateAndGenerateCalldata({
            proxyAddress: options.proxy,
            oldContractName: options.old,
            newContractName: options.new,
            outputPath: options.output,
            hre
        });
        // 6. 显示成功信息
        console.log(chalk.green.bold('\n✅ 验证成功！\n'));
        console.log(chalk.cyan('升级信息摘要:'));
        console.log(chalk.gray('─'.repeat(60)));
        console.log(`${chalk.white('代理合约:')} ${chalk.yellow(result.proxyAddress)}`);
        console.log(`${chalk.white('旧实现:')} ${chalk.gray(result.oldImplementation)}`);
        console.log(`${chalk.white('新实现:')} ${chalk.green(result.newImplementation)}`);
        console.log('');
        console.log(`${chalk.white('Calldata:')} ${chalk.cyan(result.calldata)}`);
        console.log('');
        console.log(`${chalk.white('输出文件:')} ${chalk.gray(result.outputFile)}`);
        console.log(chalk.gray('─'.repeat(60)));
    }
    catch (error) {
        spinner.fail('验证失败');
        // 检测常见的错误并给出友好提示
        if (error.message &&
            error.message.includes('Cannot find module') &&
            error.message.includes('hardhat/config')) {
            console.error(chalk.red('\n❌ Hardhat 配置文件导入错误\n'));
            console.error(chalk.yellow('问题：你的 hardhat.config.ts 中的导入语句与当前环境不兼容。\n'));
            console.error(chalk.cyan('💡 解决方案：\n'));
            console.error(chalk.white('方案 1：修改导入语句（推荐）'));
            console.error(chalk.gray('  将 hardhat.config.ts 中的导入语句改为：'));
            console.error(chalk.green('  import { HardhatUserConfig } from "hardhat/config.js"'));
            console.error(chalk.gray('  （添加 .js 扩展名）\n'));
        }
        else if (error.message && error.message.includes('not found in config')) {
            console.error(chalk.red('\n❌ 网络配置错误\n'));
            console.error(chalk.yellow(`网络 "${options.network}" 未在 hardhat.config 中配置\n`));
            console.error(chalk.cyan('💡 解决方案：\n'));
            console.error(chalk.white('请在 hardhat.config 中添加该网络的配置'));
        }
        else if (error.message && error.message.includes('升级存在风险')) {
            console.error(chalk.red('\n❌ 升级安全性验证失败\n'));
            console.error(chalk.yellow('请查看上面的详细错误信息，并修复后重试'));
        }
        else {
            console.error(chalk.red('\n错误:'), error.message);
            if (error.stack && process.env.DEBUG) {
                console.error(chalk.gray(error.stack));
            }
        }
        process.exit(1);
    }
}
//# sourceMappingURL=validate.js.map