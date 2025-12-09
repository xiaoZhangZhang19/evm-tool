import { validateUpgradeSafety } from '@openzeppelin/upgrades-core';
import * as path from 'path';
import * as fs from 'fs';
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
export async function validateAndGenerateCalldata(options) {
    const { proxyAddress, oldContractName, newContractName, outputPath, hre } = options;
    const PROXY_ADDRESS = proxyAddress;
    const OLD_CONTRACT_NAME = oldContractName;
    const NEW_CONTRACT_NAME = newContractName;
    console.log('\n🔍 开始升级安全性验证流程...');
    console.log('=====================================\n');
    // 检查是否是同一个合约的升级
    const isSameContract = OLD_CONTRACT_NAME === NEW_CONTRACT_NAME;
    if (isSameContract) {
        console.log('📌 检测到同一合约升级模式（修改现有合约）');
    }
    else {
        console.log('📌 检测到不同合约升级模式（从 A 升级到 B）');
    }
    console.log('');
    // Step 0: 清理并编译合约生成 build-info
    console.log('🔨 Step 0: 清理并编译合约...');
    const buildInfoDir = path.join(process.cwd(), 'artifacts/build-info');
    try {
        console.log('   🧹 清理旧的编译文件...');
        await hre.run('clean');
        console.log('   🔧 编译合约...');
        await hre.run('compile', { quiet: true });
        console.log('   ✅ 编译完成\n');
    }
    catch (error) {
        console.error('   ❌ 编译失败:', error.message);
        throw error;
    }
    // 检查 build-info 文件
    if (!fs.existsSync(buildInfoDir)) {
        const error = new Error('build-info 目录不存在');
        console.error('❌ 错误: build-info 目录不存在');
        throw error;
    }
    const buildInfoFiles = fs.readdirSync(buildInfoDir).filter(f => f.endsWith('.json'));
    if (buildInfoFiles.length === 0) {
        const error = new Error('build-info 目录中没有文件');
        console.error('❌ 错误: build-info 目录中没有文件');
        throw error;
    }
    console.log(`📂 找到 ${buildInfoFiles.length} 个 build-info 文件\n`);
    // 从链上读取当前实现合约地址
    let OLD_IMPLEMENTATION;
    try {
        OLD_IMPLEMENTATION = await hre.upgrades.erc1967.getImplementationAddress(PROXY_ADDRESS);
    }
    catch (error) {
        console.log('⚠️  通过 upgrades.erc1967 获取实现地址失败，尝试手动读取...');
        const implementationSlot = '0x360894a13ba1a3210667c828492db98dca3e2076cc3735a920a3ca505d382bbc';
        const rawImplementationAddress = await hre.ethers.provider.getStorage(PROXY_ADDRESS, implementationSlot);
        OLD_IMPLEMENTATION = '0x' + rawImplementationAddress.slice(-40);
    }
    console.log('📋 当前合约信息:');
    console.log('=====================================');
    console.log('代理合约地址:', PROXY_ADDRESS);
    console.log('当前实现地址:', OLD_IMPLEMENTATION);
    console.log('=====================================\n');
    // Step 1: 部署新的实现合约（不升级代理）
    console.log(`📦 Step 1: 部署新的实现合约（${NEW_CONTRACT_NAME}）...`);
    const NewContractFactory = await hre.ethers.getContractFactory(NEW_CONTRACT_NAME);
    // 只部署实现合约，不通过代理
    const newImplementation = await NewContractFactory.deploy();
    await newImplementation.waitForDeployment();
    const newImplementationAddress = await newImplementation.getAddress();
    console.log('✅ 新实现合约部署完成:', newImplementationAddress);
    console.log('');
    // Step 2: 验证升级安全性
    console.log('🔐 Step 2: 验证升级安全性...');
    console.log('');
    // 对于同一合约升级，validateUpgradeSafety 不支持（因为完全限定名相同）
    // 我们跳过这一步，直接使用 Hardhat Upgrades 插件验证
    if (isSameContract) {
        console.log('📌 检测到同一合约升级，跳过 validateUpgradeSafety');
        console.log('   原因: OpenZeppelin 的 validateUpgradeSafety 不支持同名合约的比较');
        console.log('   将使用 Hardhat Upgrades 插件的链上验证（Step 3）');
        console.log('');
    }
    else {
        // 不同合约升级，使用 validateUpgradeSafety 进行验证
        try {
            // 动态从 build-info 文件中查找合约的完全限定名
            const findContractFQN = (contractName, searchDir) => {
                const buildInfoFiles = fs.readdirSync(searchDir).filter(f => f.endsWith('.json'));
                for (const file of buildInfoFiles) {
                    const buildInfoPath = path.join(searchDir, file);
                    const buildInfo = JSON.parse(fs.readFileSync(buildInfoPath, 'utf8'));
                    // 遍历 build-info 中的所有合约
                    const contracts = buildInfo.output?.contracts || {};
                    for (const [sourcePath, sourceContracts] of Object.entries(contracts)) {
                        if (typeof sourceContracts === 'object' && sourceContracts !== null) {
                            for (const contractNameInSource of Object.keys(sourceContracts)) {
                                if (contractNameInSource === contractName) {
                                    // 找到匹配的合约，返回完全限定名
                                    return `${sourcePath}:${contractName}`;
                                }
                            }
                        }
                    }
                }
                throw new Error(`未找到合约 ${contractName} 的完全限定名（搜索目录: ${searchDir}）`);
            };
            const newContractFQN = findContractFQN(NEW_CONTRACT_NAME, buildInfoDir);
            const oldContractFQN = findContractFQN(OLD_CONTRACT_NAME, buildInfoDir);
            console.log('🔍 自动识别的完全限定名:');
            console.log('   新合约:', newContractFQN);
            console.log('   旧合约:', oldContractFQN);
            console.log('');
            const report = await validateUpgradeSafety(buildInfoDir, newContractFQN, oldContractFQN, {
                unsafeAllow: ["delegatecall"],
                unsafeAllowRenames: false,
                unsafeSkipStorageCheck: false,
            });
            console.log('📊 验证报告:');
            console.log('=====================================');
            console.log('验证结果:', report.ok ? '✅ 通过' : '❌ 失败');
            console.log('已通过的合约数量:', report.numPassed);
            console.log('总合约数量:', report.numTotal);
            if (!report.ok) {
                console.log('');
                console.log('❌ 发现升级风险:');
                console.log(report.explain(true));
                console.log('');
                console.log('⚠️  升级存在风险，不建议继续！');
                const error = new Error('升级存在风险');
                throw error;
            }
            console.log('✅ 升级安全性验证通过！');
            console.log('=====================================\n');
        }
        catch (error) {
            console.error('❌ 验证过程出错:', error.message);
            console.error('详细错误:', error);
            throw error;
        }
    }
    // Step 3: 使用 Hardhat Upgrades 插件进行验证
    if (isSameContract) {
        console.log('🔐 Step 3: 使用 Hardhat Upgrades 插件进行链上验证（主要验证）...');
    }
    else {
        console.log('🔐 Step 3: 使用 Hardhat Upgrades 插件进行额外验证...');
    }
    try {
        // 验证新实现合约是否可以安全升级
        // 这会从链上读取当前实现合约并与新合约进行比较
        await hre.upgrades.validateUpgrade(PROXY_ADDRESS, NewContractFactory, {
            kind: 'uups'
        });
        console.log('✅ Hardhat Upgrades 插件验证通过！');
        if (isSameContract) {
            console.log('   ℹ️  已验证：存储布局兼容、无危险操作、升级安全');
        }
        console.log('');
    }
    catch (error) {
        console.error('❌ Hardhat Upgrades 验证失败:', error.message);
        console.error('');
        console.error('⚠️  升级存在风险，不建议继续！');
        throw error;
    }
    // Step 4: 生成 upgradeToAndCall 的 calldata
    console.log('📝 Step 4: 生成 upgradeToAndCall calldata...');
    // 准备初始化数据（如果升级后需要调用某个函数）
    // 这里我们不需要调用任何初始化函数，所以传空数据
    const initData = '0x'; // 空数据，如果需要调用函数可以使用: NewContractFactory.interface.encodeFunctionData('functionName', [args])
    // 如果需要在升级后立即调用某个函数，可以这样生成 calldata:
    // const initData = NewContractFactory.interface.encodeFunctionData('setY', [100]);
    // 生成 upgradeToAndCall 的 calldata
    // upgradeToAndCall(address newImplementation, bytes memory data)
    const upgradeInterface = new hre.ethers.Interface([
        'function upgradeToAndCall(address newImplementation, bytes memory data) payable'
    ]);
    const upgradeCalldata = upgradeInterface.encodeFunctionData('upgradeToAndCall', [
        newImplementationAddress,
        initData
    ]);
    console.log('');
    console.log('✅ Calldata 生成完成！');
    console.log('=====================================');
    console.log('');
    console.log('📋 升级信息摘要:');
    console.log('-------------------------------------');
    console.log('代理合约地址:', PROXY_ADDRESS);
    console.log('旧实现合约:', OLD_IMPLEMENTATION);
    console.log('新实现合约:', newImplementationAddress);
    console.log('');
    console.log('🔧 upgradeToAndCall:');
    console.log('-------------------------------------');
    console.log('Target:', PROXY_ADDRESS);
    console.log('Calldata:', upgradeCalldata);
    console.log('');
    console.log('=====================================');
    console.log('');
    // 保存到文件
    const outputData = {
        proxyAddress: PROXY_ADDRESS,
        oldImplementation: OLD_IMPLEMENTATION,
        newImplementation: newImplementationAddress,
        upgradeToAndCall: {
            target: PROXY_ADDRESS,
            calldata: upgradeCalldata
        },
        timestamp: new Date().toISOString(),
        network: (await hre.ethers.provider.getNetwork()).name
    };
    const finalOutputPath = outputPath || path.join(process.cwd(), 'upgradeCalldata.json');
    fs.writeFileSync(finalOutputPath, JSON.stringify(outputData, null, 2));
    console.log('💾 升级信息已保存到:', finalOutputPath);
    console.log('');
    console.log('=====================================\n');
    return {
        proxyAddress: PROXY_ADDRESS,
        oldImplementation: OLD_IMPLEMENTATION,
        newImplementation: newImplementationAddress,
        calldata: upgradeCalldata,
        outputFile: finalOutputPath,
        success: true
    };
}
//# sourceMappingURL=validateAndGenerateCalldata.js.map
//# sourceMappingURL=validateAndGenerateCalldata.js.map