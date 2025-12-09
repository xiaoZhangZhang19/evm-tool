import chalk from 'chalk';
import ora from 'ora';
import { parseCalldata, parseMultipleCalldata } from '../core/parseCalldata.js';
import fs from 'fs-extra';
import path from 'path';
/**
 * 执行 calldata 解析
 */
export async function parseCalldataCommand(options) {
    const spinner = ora();
    try {
        // 1. 确定输入方式
        let result;
        if (options.input) {
            // 从 JSON 文件读取
            const inputPath = path.resolve(options.input);
            if (!fs.existsSync(inputPath)) {
                throw new Error(`输入文件不存在: ${inputPath}`);
            }
            spinner.start('读取输入文件...');
            const inputContent = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
            spinner.succeed('输入文件读取成功');
            // 检查是否是批量解析（数组）
            if (Array.isArray(inputContent)) {
                const results = await parseMultipleCalldata(inputContent);
                // 保存结果
                if (options.output) {
                    const outputPath = path.resolve(options.output);
                    // 使用自定义的 replacer 函数处理 BigInt
                    fs.writeFileSync(outputPath, JSON.stringify(results, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2));
                    console.log(chalk.green(`\n💾 解析结果已保存到: ${outputPath}\n`));
                }
                // 检查是否有失败的
                const failures = results.filter(r => !r.success);
                if (failures.length > 0) {
                    process.exit(1);
                }
                return;
            }
            else {
                // 单个解析
                result = await parseCalldata(inputContent);
            }
        }
        else if (options.to && options.calldata) {
            // 从命令行参数解析
            const input = {
                to: options.to,
                calldata: options.calldata
            };
            if (options.contract) {
                input.contractName = options.contract;
            }
            if (options.abiPath) {
                input.abiPath = options.abiPath;
            }
            result = await parseCalldata(input);
        }
        else {
            throw new Error('请提供输入参数:\n' +
                '  方式1: 使用 --input <文件路径> 从 JSON 文件读取\n' +
                '  方式2: 使用 --to <地址> --calldata <数据> [--contract <合约名>] [--abi-path <ABI路径>]');
        }
        // 2. 保存结果到文件（如果指定）
        if (options.output && result) {
            const outputPath = path.resolve(options.output);
            // 使用自定义的 replacer 函数处理 BigInt
            fs.writeFileSync(outputPath, JSON.stringify(result, (_key, value) => typeof value === 'bigint' ? value.toString() : value, 2));
            console.log(chalk.green(`💾 解析结果已保存到: ${outputPath}\n`));
        }
        // 3. 检查是否成功
        if (!result.success) {
            process.exit(1);
        }
    }
    catch (error) {
        spinner.fail('解析失败');
        console.error(chalk.red('\n错误:'), error.message);
        if (error.stack && process.env.DEBUG) {
            console.error(chalk.gray(error.stack));
        }
        process.exit(1);
    }
}
//# sourceMappingURL=parse.js.map