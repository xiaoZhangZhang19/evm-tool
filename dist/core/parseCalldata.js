import { ethers } from 'ethers';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
/**
 * 在 artifacts 目录中递归查找合约的 ABI
 */
function findContractABI(contractName, searchDir = 'artifacts') {
    const fullSearchDir = path.isAbsolute(searchDir) ? searchDir : path.join(process.cwd(), searchDir);
    if (!fs.existsSync(fullSearchDir)) {
        return null;
    }
    // 递归搜索函数
    function searchRecursive(dir) {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                // 跳过 build-info 目录
                if (entry.name === 'build-info') {
                    continue;
                }
                const result = searchRecursive(fullPath);
                if (result) {
                    return result;
                }
            }
            else if (entry.isFile() && entry.name.endsWith('.json')) {
                // 检查文件名是否匹配（不包括 .dbg.json 文件）
                if (entry.name === `${contractName}.json`) {
                    try {
                        const content = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
                        // 验证是否包含 ABI
                        if (content.abi && Array.isArray(content.abi)) {
                            console.log(chalk.gray(`   ℹ️  找到 ABI: ${fullPath}`));
                            return content.abi;
                        }
                    }
                    catch (error) {
                        // 忽略无效的 JSON 文件
                    }
                }
            }
        }
        return null;
    }
    return searchRecursive(fullSearchDir);
}
/**
 * 从文件路径加载 ABI
 */
function loadABIFromPath(abiPath) {
    const fullPath = path.isAbsolute(abiPath) ? abiPath : path.join(process.cwd(), abiPath);
    if (!fs.existsSync(fullPath)) {
        throw new Error(`ABI 文件不存在: ${fullPath}`);
    }
    const content = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    // 如果是 Hardhat artifacts 格式
    if (content.abi && Array.isArray(content.abi)) {
        return content.abi;
    }
    // 如果直接就是 ABI 数组
    if (Array.isArray(content)) {
        return content;
    }
    throw new Error(`无效的 ABI 文件格式: ${fullPath}`);
}
/**
 * 格式化参数值以便显示
 */
function formatValue(value, type) {
    if (value === null || value === undefined) {
        return 'null';
    }
    // 处理数组
    if (Array.isArray(value)) {
        return `[${value.map(v => formatValue(v, type.replace('[]', ''))).join(', ')}]`;
    }
    // 处理 BigInt
    if (typeof value === 'bigint' || (value && value._isBigNumber)) {
        return value.toString();
    }
    // 处理对象（元组/结构体）
    if (typeof value === 'object') {
        // 如果有 toJSON 方法，使用它
        if (typeof value.toJSON === 'function') {
            return JSON.stringify(value.toJSON(), null, 2);
        }
        return JSON.stringify(value, (_key, val) => typeof val === 'bigint' ? val.toString() : val, 2);
    }
    // 处理布尔值
    if (typeof value === 'boolean') {
        return value ? 'true' : 'false';
    }
    // 处理字符串（如果是地址，保持原样）
    if (typeof value === 'string') {
        return value;
    }
    return String(value);
}
/**
 * 解析 calldata
 *
 * 支持三种 ABI 来源方式：
 * 1. 通过 contractName 从 artifacts 目录自动查找
 * 2. 通过 abiPath 指定 ABI 文件路径
 * 3. 通过 abi 参数直接提供 ABI 数组
 *
 * @param input - 解析输入参数
 * @returns 解析结果
 */
export async function parseCalldata(input) {
    console.log('\n🔍 开始解析 Calldata...');
    console.log('=====================================\n');
    try {
        // 验证必需参数
        if (!input.to || !input.calldata) {
            throw new Error('缺少必需参数: to 和 calldata 是必需的');
        }
        // 验证 calldata 格式
        if (!input.calldata.startsWith('0x')) {
            throw new Error('calldata 必须以 0x 开头');
        }
        if (input.calldata.length < 10) {
            throw new Error('calldata 太短，至少需要包含函数选择器（4 字节）');
        }
        console.log('📋 输入信息:');
        console.log('-------------------------------------');
        console.log('目标地址:', input.to);
        if (input.contractName) {
            console.log('合约名称:', input.contractName);
        }
        console.log('Calldata 长度:', input.calldata.length, '字符 (', (input.calldata.length - 2) / 2, '字节)');
        console.log('函数选择器:', input.calldata.slice(0, 10));
        console.log('');
        // 获取 ABI
        let abi = null;
        let abiSource = '';
        // 优先级：直接提供的 ABI > 指定路径 > 自动查找
        if (input.abi && Array.isArray(input.abi)) {
            console.log('📖 使用直接提供的 ABI...');
            abi = input.abi;
            abiSource = '直接提供';
        }
        else if (input.abiPath) {
            console.log('📖 从指定路径加载 ABI...');
            console.log('   路径:', input.abiPath);
            abi = loadABIFromPath(input.abiPath);
            abiSource = input.abiPath;
        }
        else if (input.contractName) {
            console.log('📖 从 artifacts 目录查找 ABI...');
            console.log('   合约名称:', input.contractName);
            abi = findContractABI(input.contractName);
            if (!abi) {
                throw new Error(`未找到合约 "${input.contractName}" 的 ABI。`);
            }
            abiSource = 'artifacts 目录';
        }
        else {
            throw new Error('缺少 ABI 来源。');
        }
        console.log(chalk.green('   ✅ ABI 加载成功'));
        console.log('');
        // 创建 Contract Interface
        const iface = new ethers.Interface(abi);
        // 解析 calldata
        console.log('🔧 解析 Calldata...');
        const txData = iface.parseTransaction({ data: input.calldata });
        if (!txData) {
            throw new Error('无法解析 calldata，函数签名可能不在提供的 ABI 中');
        }
        console.log(chalk.green('   ✅ 解析成功'));
        console.log('');
        // 提取函数信息
        const functionFragment = txData.fragment;
        const functionName = txData.name;
        const functionSignature = txData.signature;
        const selector = txData.selector;
        const args = txData.args;
        // 构建参数信息
        const argsList = functionFragment.inputs.map((input, index) => ({
            name: input.name || `arg${index}`,
            type: input.type,
            value: args[index],
            formattedValue: formatValue(args[index], input.type)
        }));
        // 打印结果
        console.log('=====================================');
        console.log(chalk.bold.cyan('📋 解析结果'));
        console.log('=====================================');
        console.log('');
        console.log(chalk.bold('基本信息:'));
        console.log('-------------------------------------');
        console.log('合约地址:', chalk.yellow(input.to));
        if (input.contractName) {
            console.log('合约名称:', chalk.yellow(input.contractName));
        }
        console.log('ABI 来源:', chalk.gray(abiSource));
        console.log('');
        console.log(chalk.bold('函数信息:'));
        console.log('-------------------------------------');
        console.log('函数名称:', chalk.green(functionName));
        console.log('函数签名:', chalk.green(functionSignature));
        console.log('函数选择器:', chalk.green(selector));
        console.log('');
        if (argsList.length > 0) {
            console.log(chalk.bold('📝 参数列表:'));
            console.log('-------------------------------------');
            argsList.forEach((arg, index) => {
                console.log(chalk.cyan(`  [${index}] ${arg.name}`) + chalk.gray(` (${arg.type}):`));
                console.log('      ' + chalk.white(arg.formattedValue));
            });
        }
        else {
            console.log(chalk.bold('📝 参数列表:'));
            console.log('-------------------------------------');
            console.log(chalk.gray('  (无参数)'));
        }
        console.log('');
        console.log('=====================================\n');
        return {
            success: true,
            to: input.to,
            contractName: input.contractName,
            functionName,
            functionSignature,
            selector,
            args: argsList,
            rawCalldata: input.calldata
        };
    }
    catch (error) {
        console.error(chalk.red('❌ 解析失败:'), error.message);
        console.log('');
        return {
            success: false,
            to: input.to,
            contractName: input.contractName,
            functionName: '',
            functionSignature: '',
            selector: input.calldata.slice(0, 10),
            args: [],
            rawCalldata: input.calldata,
            error: error.message
        };
    }
}
/**
 * 从 JSON 文件解析 calldata
 */
export async function parseCalldataFromFile(filePath) {
    const fullPath = path.isAbsolute(filePath) ? filePath : path.join(process.cwd(), filePath);
    if (!fs.existsSync(fullPath)) {
        throw new Error(`文件不存在: ${fullPath}`);
    }
    console.log(chalk.gray(`📂 读取输入文件: ${fullPath}`));
    const input = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    return parseCalldata(input);
}
/**
 * 批量解析多个 calldata
 */
export async function parseMultipleCalldata(inputs) {
    console.log(chalk.bold.cyan(`\n🔄 批量解析 ${inputs.length} 个 Calldata\n`));
    const results = [];
    for (let i = 0; i < inputs.length; i++) {
        console.log(chalk.bold(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`));
        console.log(chalk.bold(`📦 [${i + 1}/${inputs.length}]`));
        console.log(chalk.bold(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`));
        const result = await parseCalldata(inputs[i]);
        results.push(result);
    }
    // 打印汇总
    const successCount = results.filter(r => r.success).length;
    const failureCount = results.length - successCount;
    console.log(chalk.bold.cyan('\n📊 批量解析完成'));
    console.log('=====================================');
    console.log('总数:', results.length);
    console.log('成功:', chalk.green(successCount));
    console.log('失败:', failureCount > 0 ? chalk.red(failureCount) : chalk.gray(failureCount));
    console.log('=====================================\n');
    return results;
}
//# sourceMappingURL=parseCalldata.js.map
//# sourceMappingURL=parseCalldata.js.map