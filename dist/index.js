import { Command } from 'commander';
import chalk from 'chalk';
import { checkBytecode } from './commands/check.js';
import { syncUpgrade } from './commands/sync.js';
import { validateUpgrade } from './commands/validate.js';
import { fixConfig } from './commands/fix.js';
import { parseCalldataCommand } from './commands/parse.js';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// 读取 package.json 获取版本号
const packageJson = JSON.parse(readFileSync(join(__dirname, '../package.json'), 'utf-8'));
const program = new Command();
program
    .name('evm-tool')
    .description('🛠️  智能合约工具集 - 字节码检查、合约升级验证')
    .version(packageJson.version, '-v, --version', '显示版本号');
// check 命令
program
    .command('check')
    .description('执行字节码检查')
    .option('-c, --contract <name>', '指定要检查的合约名称')
    .option('-n, --network <name>', '指定要检查的网络名称')
    .option('--config <path>', '指定配置文件路径 (默认: ./contractInfo.json)')
    .option('-o, --output <path>', '指定输出报告文件路径 (默认: ./bytecode-check-report.json)')
    .action(async (options) => {
    try {
        await checkBytecode(options);
    }
    catch (error) {
        console.error(chalk.red('\n❌ 执行失败:'), error.message);
        process.exit(1);
    }
});
// sync 命令
program
    .command('sync')
    .description('同步链上合约状态到本地 .openzeppelin 文件')
    .requiredOption('--proxy <address>', '代理合约地址')
    .requiredOption('--contract <name>', '合约名称')
    .option('-n, --network <name>', '网络名称')
    .action(async (options) => {
    try {
        await syncUpgrade(options);
    }
    catch (error) {
        console.error(chalk.red('\n❌ 执行失败:'), error.message);
        process.exit(1);
    }
});
// validate 命令
program
    .command('validate')
    .description('验证合约升级安全性并生成 calldata')
    .requiredOption('--proxy <address>', '代理合约地址')
    .requiredOption('--old <name>', '旧合约名称')
    .requiredOption('--new <name>', '新合约名称')
    .option('-n, --network <name>', '网络名称')
    .option('-o, --output <path>', '输出文件路径 (默认: ./upgradeCalldata.json)')
    .action(async (options) => {
    try {
        await validateUpgrade(options);
    }
    catch (error) {
        console.error(chalk.red('\n❌ 执行失败:'), error.message);
        process.exit(1);
    }
});
// fix 命令
program
    .command('fix')
    .description('自动修复 Hardhat 配置文件的兼容性问题')
    .option('--yes', '跳过确认，直接修复')
    .option('--check', '仅检查问题，不执行修复')
    .action(async (options) => {
    try {
        await fixConfig(options);
    }
    catch (error) {
        console.error(chalk.red('\n❌ 执行失败:'), error.message);
        process.exit(1);
    }
});
// parse 命令
program
    .command('parse')
    .description('解析 calldata，显示函数名称和参数')
    .option('-i, --input <path>', '输入 JSON 文件路径')
    .option('--to <address>', '目标合约地址')
    .option('--calldata <data>', 'calldata 十六进制数据')
    .option('-c, --contract <name>', '合约名称（从 artifacts 查找 ABI）')
    .option('--abi-path <path>', 'ABI 文件路径')
    .option('-o, --output <path>', '输出 JSON 文件路径')
    .action(async (options) => {
    try {
        await parseCalldataCommand(options);
    }
    catch (error) {
        console.error(chalk.red('\n❌ 执行失败:'), error.message);
        process.exit(1);
    }
});
// 显示帮助信息（无命令时）
program.action(() => {
    program.outputHelp();
});
export async function run() {
    program.parse(process.argv);
    // 如果没有提供命令，显示帮助
    if (!process.argv.slice(2).length) {
        program.outputHelp();
    }
}
//# sourceMappingURL=index.js.map