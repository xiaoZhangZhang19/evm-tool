import chalk from 'chalk';
import ora from 'ora';
import { detectAndFixWithPrompt, findHardhatConfig, fixConfigIssues } from '../utils/configFixer.js';
/**
 * 执行配置文件修复
 */
export async function fixConfig(options = {}) {
    const spinner = ora();
    try {
        console.log(chalk.cyan('\n🔧 配置修复工具\n'));
        // 1. 查找配置文件
        spinner.start('正在查找 Hardhat 配置文件...');
        const configPath = findHardhatConfig();
        if (!configPath) {
            spinner.fail('未找到 hardhat.config.ts 或 hardhat.config.js');
            console.log(chalk.yellow('\n请确保在 Hardhat 项目根目录下运行此命令'));
            process.exit(1);
        }
        spinner.succeed(`找到配置文件: ${chalk.gray(configPath)}`);
        // 2. 仅检查模式
        if (options.check) {
            spinner.start('正在检查配置问题...');
            const { detectConfigIssues } = await import('../utils/configFixer.js');
            const detection = await detectConfigIssues(configPath);
            if (!detection.hasIssues) {
                spinner.succeed('配置文件检查通过');
                console.log(chalk.green('\n✅ 未发现需要修复的问题\n'));
                return;
            }
            spinner.info(`发现 ${detection.issues.length} 个问题`);
            console.log(chalk.yellow('\n检测到以下问题：\n'));
            detection.issues.forEach((issue, index) => {
                console.log(chalk.yellow(`  ${index + 1}. ${issue.description}`));
                console.log(chalk.gray(`     ${issue.match.substring(0, 70)}${issue.match.length > 70 ? '...' : ''}`));
            });
            console.log(chalk.blue('\n💡 运行 "npx evm-tool fix" 自动修复这些问题\n'));
            process.exit(1);
        }
        // 3. 自动修复模式（--yes）
        if (options.yes) {
            spinner.start('正在修复配置问题...');
            const success = await fixConfigIssues(configPath, true);
            if (success) {
                spinner.succeed('配置文件修复完成');
                console.log(chalk.green('\n✅ 所有问题已修复\n'));
                console.log(chalk.blue('💡 现在可以运行 "npx evm-tool check" 进行检查\n'));
            }
            else {
                spinner.fail('修复失败');
                process.exit(1);
            }
            return;
        }
        // 4. 交互式修复（默认）
        spinner.stop();
        const success = await detectAndFixWithPrompt();
        if (success) {
            console.log(chalk.green('\n✅ 修复完成\n'));
            console.log(chalk.blue('💡 现在可以运行 "npx evm-tool check" 进行检查\n'));
        }
        else {
            process.exit(1);
        }
    }
    catch (error) {
        spinner.fail('执行失败');
        console.error(chalk.red('\n错误:'), error.message);
        console.error(chalk.gray(error.stack));
        process.exit(1);
    }
}
//# sourceMappingURL=fix.js.map