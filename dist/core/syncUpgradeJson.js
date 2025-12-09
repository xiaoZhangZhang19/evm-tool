import * as path from 'path';
import * as fs from 'fs';
/**
 * 同步链上合约状态到本地 .openzeppelin 网络文件
 *
 * 使用场景：
 * 当合约升级是通过 calldata 方式由其他人执行时，本地的 .openzeppelin 文件不会自动更新
 * 使用此脚本可以从链上读取最新状态并更新本地文件，确保下次升级验证时有正确的参考
 *
 * @param options - 同步选项
 */
export async function syncNetworkFile(options) {
    const { proxyAddress, contractName, networkName, hre } = options;
    console.log('\n🔄 开始同步链上状态到本地网络文件...');
    console.log('=====================================\n');
    const PROXY_ADDRESS = proxyAddress;
    const CONTRACT_NAME = contractName;
    // 获取网络名称和 chainId
    const network = await hre.ethers.provider.getNetwork();
    const chainId = Number(network.chainId);
    const NETWORK_NAME = networkName || network.name;
    console.log('📋 同步配置:');
    console.log('-------------------------------------');
    console.log('代理合约地址:', PROXY_ADDRESS);
    console.log('合约名称:', CONTRACT_NAME);
    console.log('网络:', NETWORK_NAME);
    console.log('Chain ID:', chainId);
    console.log('-------------------------------------\n');
    // Step 1: 编译合约以获取最新的存储布局
    console.log('🔨 Step 1: 编译合约获取存储布局...');
    try {
        await hre.run('compile', { quiet: true });
        console.log('✅ 编译完成\n');
    }
    catch (error) {
        console.error('❌ 编译失败:', error.message);
        throw error;
    }
    // Step 2: 从链上读取当前实现合约地址
    console.log('🔍 Step 2: 读取链上实现合约地址...');
    let currentImplementation;
    try {
        currentImplementation = await hre.upgrades.erc1967.getImplementationAddress(PROXY_ADDRESS);
        console.log('✅ 当前实现合约:', currentImplementation);
        console.log('');
    }
    catch (error) {
        console.error('❌ 读取实现地址失败:', error.message);
        throw error;
    }
    // Step 3: 获取实现合约的部署交易哈希（尝试从事件获取）
    console.log('🔍 Step 3: 获取实现合约部署信息...');
    let implTxHash = '0x0'; // 默认值，如果无法获取
    try {
        // 尝试通过 Upgraded 事件获取升级交易哈希
        const proxyContract = await hre.ethers.getContractAt('UUPSUpgradeable', PROXY_ADDRESS);
        const currentBlock = await hre.ethers.provider.getBlockNumber();
        // 免费 RPC 节点通常限制查询范围，使用较小的区块范围
        // 可以分批查询，从最近的区块开始往前查
        const batchSize = 5000; // 每次查询 5000 个区块
        const maxBatches = 3000; // 最多查 3000 批（15000000 个区块）
        let found = false;
        for (let i = 0; i < maxBatches && !found; i++) {
            const toBlock = currentBlock - (i * batchSize);
            const fromBlock = Math.max(0, toBlock - batchSize);
            try {
                const filter = proxyContract.filters.Upgraded();
                const events = await proxyContract.queryFilter(filter, fromBlock, toBlock);
                if (events.length > 0) {
                    // 找到最后一次升级到当前实现的事件
                    const latestUpgrade = events
                        .reverse()
                        .find((event) => event.args && event.args[0].toLowerCase() === currentImplementation.toLowerCase());
                    if (latestUpgrade) {
                        implTxHash = latestUpgrade.transactionHash;
                        console.log('✅ 找到升级交易:', implTxHash);
                        found = true;
                        break;
                    }
                }
            }
            catch (batchError) {
                if (i === 0) {
                    console.log(`⚠️  查询区块范围 ${fromBlock}-${toBlock} 失败: ${batchError.message}`);
                }
            }
        }
        if (!found) {
            console.log('⚠️  未找到对应的升级事件（可能需要查询更早的区块），使用默认交易哈希');
        }
    }
    catch (error) {
        console.log('⚠️  获取交易哈希失败，使用默认值:', error.message);
    }
    console.log('');
    // Step 4: 使用 OpenZeppelin 官方的 forceImport 方法同步状态
    console.log('📊 Step 4: 使用 forceImport 同步链上状态...');
    console.log('   这会自动更新 .openzeppelin 文件，包括完整的存储布局和命名空间');
    console.log('');
    try {
        const ContractFactory = await hre.ethers.getContractFactory(CONTRACT_NAME);
        // forceImport: 强制导入已存在的代理，更新本地 .openzeppelin 文件
        // 这是 OpenZeppelin 官方推荐的同步方式
        await hre.upgrades.forceImport(PROXY_ADDRESS, ContractFactory, {
            kind: 'uups'
        });
        console.log('✅ forceImport 完成！');
        console.log('');
    }
    catch (error) {
        console.error('❌ forceImport 失败:', error.message);
        console.error('');
        throw error;
    }
    // Step 5: 查找正确的网络文件并补充交易哈希
    console.log('📊 Step 5: 查找网络文件并补充交易哈希...');
    const openzeppelinDir = path.join(process.cwd(), '.openzeppelin');
    // 查找实际的网络文件
    // OpenZeppelin 插件可能生成不同格式的文件名
    let networkFilePath = null;
    let actualNetworkName = NETWORK_NAME;
    if (fs.existsSync(openzeppelinDir)) {
        // 可能的文件名列表（按优先级）
        const possibleFileNames = [
            `${NETWORK_NAME}.json`, // 优先使用指定的网络名
            `${network.name}.json`, // 使用 ethers 返回的网络名
            `unknown-${chainId}.json`, // 未知网络格式
        ];
        // 如果网络名是 'unknown'，优先使用 chainId 格式
        if (network.name === 'unknown' || NETWORK_NAME.startsWith('unknown')) {
            possibleFileNames.unshift(`unknown-${chainId}.json`);
        }
        // 查找存在的文件
        for (const fileName of possibleFileNames) {
            const filePath = path.join(openzeppelinDir, fileName);
            if (fs.existsSync(filePath)) {
                networkFilePath = filePath;
                actualNetworkName = fileName.replace('.json', '');
                console.log('   ✅ 找到网络文件:', fileName);
                break;
            }
        }
        // 如果都不存在，列出目录下的所有文件帮助调试
        if (!networkFilePath) {
            const files = fs.readdirSync(openzeppelinDir).filter(f => f.endsWith('.json'));
            if (files.length > 0) {
                console.log('   ⚠️  未找到匹配的网络文件，但目录下存在以下文件:');
                files.forEach(f => console.log(`      - ${f}`));
                // 尝试通过 chainId 智能匹配
                const matchedFile = files.find(f => f.includes(`-${chainId}.json`) || f === `unknown-${chainId}.json`);
                if (matchedFile) {
                    networkFilePath = path.join(openzeppelinDir, matchedFile);
                    actualNetworkName = matchedFile.replace('.json', '');
                    console.log(`   ✅ 通过 chainId 匹配到文件: ${matchedFile}`);
                }
            }
        }
    }
    if (!networkFilePath || !fs.existsSync(networkFilePath)) {
        const error = new Error('未找到 .openzeppelin 网络文件');
        console.error('❌ 错误: 未找到 .openzeppelin 网络文件');
        console.error('   预期文件名:');
        console.error(`     - ${NETWORK_NAME}.json`);
        console.error(`     - unknown-${chainId}.json`);
        console.error('   请确认 forceImport 已成功执行');
        throw error;
    }
    console.log('   📄 使用网络文件:', actualNetworkName + '.json');
    console.log('');
    let networkFile = JSON.parse(fs.readFileSync(networkFilePath, 'utf8'));
    // 查找当前代理的实现信息
    const proxyInfo = networkFile.proxies?.find((p) => p.address.toLowerCase() === PROXY_ADDRESS.toLowerCase());
    if (!proxyInfo) {
        const error = new Error('代理信息未找到');
        console.error('❌ 错误: 代理信息未找到');
        throw error;
    }
    // 查找实现合约的布局信息
    let layoutInfo = null;
    let layoutHash = '';
    let needsSave = false;
    for (const [hash, impl] of Object.entries(networkFile.impls || {})) {
        const implData = impl;
        if (implData.address.toLowerCase() === currentImplementation.toLowerCase()) {
            layoutHash = hash;
            layoutInfo = implData.layout;
            // 检查并补充交易哈希
            if (!implData.txHash && implTxHash && implTxHash !== '0x0') {
                console.log('   💾 补充交易哈希到记录...');
                console.log('      交易哈希:', implTxHash);
                // 重新构建对象，确保字段顺序：address -> txHash -> layout
                const newImpl = {
                    address: implData.address,
                    txHash: implTxHash,
                    layout: implData.layout
                };
                // 替换原有的实现记录
                networkFile.impls[hash] = newImpl;
                needsSave = true;
            }
            else if (implData.txHash) {
                console.log('   ✅ 交易哈希已存在:', implData.txHash);
            }
            else {
                console.log('   ⚠️  未获取到交易哈希');
            }
            break;
        }
    }
    // 保存更新后的文件
    if (needsSave) {
        try {
            fs.writeFileSync(networkFilePath, JSON.stringify(networkFile, null, 2));
            console.log('   💾 文件已保存');
        }
        catch (error) {
            console.error('   ❌ 保存文件失败:', error.message);
        }
    }
    console.log('');
    if (!layoutInfo) {
        const error = new Error('未找到实现合约的布局信息');
        console.error('❌ 错误: 未找到实现合约的布局信息');
        throw error;
    }
    console.log('✅ 同步结果验证通过！');
    console.log('');
    // 总结
    console.log('=====================================');
    console.log('✅ 同步完成！');
    console.log('=====================================');
    console.log('');
    console.log('📋 同步摘要:');
    console.log('-------------------------------------');
    console.log('代理合约:', PROXY_ADDRESS);
    console.log('实现合约:', currentImplementation);
    console.log('布局哈希:', layoutHash.substring(0, 16) + '...');
    console.log('存储变量:', layoutInfo.storage?.length || 0, '个');
    console.log('命名空间:', Object.keys(layoutInfo.namespaces || {}).length, '个');
    console.log('类型定义:', Object.keys(layoutInfo.types || {}).length, '个');
    console.log('网络文件:', networkFilePath);
    console.log('-------------------------------------');
    console.log('');
    // 显示命名空间详情
    if (layoutInfo.namespaces && Object.keys(layoutInfo.namespaces).length > 0) {
        console.log('📦 命名空间详情:');
        for (const [namespace, vars] of Object.entries(layoutInfo.namespaces)) {
            console.log(`   - ${namespace}: ${vars.length} 个变量`);
        }
        console.log('');
    }
    return {
        proxyAddress: PROXY_ADDRESS,
        implementationAddress: currentImplementation,
        layoutHash: layoutHash.substring(0, 16) + '...',
        networkFile: networkFilePath,
        success: true
    };
}
//# sourceMappingURL=syncUpgradeJson.js.map
//# sourceMappingURL=syncUpgradeJson.js.map