export class BytecodeChecker {
    hre;
    addressData;
    constructor(hre, addressData) {
        this.hre = hre;
        this.addressData = addressData;
    }
    /**
     * 获取链上合约的bytecode
     */
    async getOnchainBytecode(address, network) {
        try {
            const networkConfig = this.hre.config.networks[network];
            if (!networkConfig) {
                throw new Error(`Network ${network} not found in hardhat config`);
            }
            const ethers = this.hre.ethers;
            const provider = new ethers.JsonRpcProvider(networkConfig.url);
            const bytecode = await provider.getCode(address);
            return bytecode;
        }
        catch (error) {
            throw new Error(`Failed to get onchain bytecode: ${error.message}`);
        }
    }
    /**
     * 获取本地编译的bytecode（使用deployedBytecode）
     */
    async getLocalBytecode(contractName) {
        try {
            const artifact = await this.hre.artifacts.readArtifact(contractName);
            return {
                bytecode: artifact.deployedBytecode,
                abi: artifact.abi
            };
        }
        catch (error) {
            throw new Error(`Failed to get local bytecode: ${error.message}`);
        }
    }
    /**
     * 检查是否是constructor参数差异（主要是immutable变量）
     */
    checkConstructorParamsDifference(onchainCode, localCode, abi = null) {
        if (onchainCode.length !== localCode.length) {
            return { isConstructorDiff: false, reason: "长度不同" };
        }
        if (onchainCode === localCode) {
            return { isConstructorDiff: false, reason: "完全相同" };
        }
        if (abi) {
            const smartAnalysis = this.smartAnalyzeWithABI(onchainCode, localCode, abi);
            if (smartAnalysis.isConstructorDiff) {
                return smartAnalysis;
            }
        }
        return this.fallbackAnalyze(onchainCode, localCode);
    }
    /**
     * 基于ABI的智能分析
     */
    smartAnalyzeWithABI(onchainCode, localCode, abi) {
        const constructor = abi.find((item) => item.type === 'constructor');
        if (!constructor || !constructor.inputs || constructor.inputs.length === 0) {
            return this.detectImmutableVariables(onchainCode, localCode);
        }
        return this.detectConstructorParams(onchainCode, localCode, constructor);
    }
    /**
     * 检测immutable变量
     */
    detectImmutableVariables(onchainCode, localCode) {
        const matches = [];
        const zeroPattern64 = /0{64}/g;
        let match;
        while ((match = zeroPattern64.exec(localCode)) !== null) {
            const position = match.index;
            const onchainSegment = onchainCode.substr(position, 64);
            const localSegment = match[0];
            if (onchainSegment !== localSegment && /^[0-9a-f]{64}$/i.test(onchainSegment)) {
                if (onchainSegment.startsWith('000000000000000000000000') &&
                    onchainSegment.substr(24, 40) !== '0000000000000000000000000000000000000000') {
                    const address = onchainSegment.substr(24, 40);
                    matches.push({
                        position: position,
                        length: 64,
                        onchainValue: onchainSegment,
                        localValue: localSegment,
                        type: "address",
                        description: `Immutable地址变量: 0x${address}`
                    });
                }
                else {
                    try {
                        const value = BigInt('0x' + onchainSegment);
                        matches.push({
                            position: position,
                            length: 64,
                            onchainValue: onchainSegment,
                            localValue: localSegment,
                            type: "uint256",
                            description: `Immutable uint256变量: ${value.toString()}`
                        });
                    }
                    catch (e) {
                        // 忽略无法解析的值
                    }
                }
            }
        }
        if (matches.length > 0) {
            const descriptions = matches.map(m => m.description).join(", ");
            return {
                isConstructorDiff: true,
                reason: `Immutable变量差异: ${descriptions}`,
                differences: matches,
                diffCount: matches.reduce((sum, m) => sum + m.length, 0)
            };
        }
        return { isConstructorDiff: false, reason: "未检测到immutable变量模式" };
    }
    /**
     * 检测constructor参数
     */
    detectConstructorParams(onchainCode, localCode, constructor) {
        const params = constructor.inputs;
        const allMatches = [];
        for (const param of params) {
            if (param.type === 'address') {
                const addressMatches = this.findAddressParams(onchainCode, localCode, param);
                allMatches.push(...addressMatches);
            }
            else if (param.type.startsWith('uint')) {
                const uintMatches = this.findUintParams(onchainCode, localCode, param);
                allMatches.push(...uintMatches);
            }
        }
        if (allMatches.length > 0) {
            const uniqueParams = this.deduplicateParams(allMatches, params);
            const descriptions = uniqueParams.map(p => p.description).join(", ");
            return {
                isConstructorDiff: true,
                reason: `Constructor参数差异(${params.map((p) => `${p.type} ${p.name}`).join(', ')}): ${descriptions}`,
                differences: uniqueParams,
                diffCount: allMatches.reduce((sum, m) => sum + m.length, 0)
            };
        }
        return { isConstructorDiff: false, reason: "未检测到constructor参数模式" };
    }
    /**
     * 去重参数：按顺序匹配参数
     */
    deduplicateParams(allMatches, params) {
        const uniqueAddresses = [];
        const seenAddresses = new Set();
        for (const match of allMatches) {
            const address = match.address || match.onchainValue;
            if (!seenAddresses.has(address)) {
                seenAddresses.add(address);
                uniqueAddresses.push({
                    address: address,
                    match: match
                });
            }
        }
        const uniqueParams = [];
        const addressParams = params.filter(p => p.type === 'address');
        const reversedAddresses = [...uniqueAddresses].reverse();
        for (let i = 0; i < addressParams.length && i < reversedAddresses.length; i++) {
            const param = addressParams[i];
            const addressInfo = reversedAddresses[i];
            uniqueParams.push({
                ...addressInfo.match,
                description: `${param.name}(${param.type}): 0x${addressInfo.address}`
            });
        }
        return uniqueParams;
    }
    /**
     * 查找地址参数
     */
    findAddressParams(onchainCode, localCode, param) {
        const matches = [];
        const zeroPattern64 = /0{64}/g;
        let match;
        while ((match = zeroPattern64.exec(localCode)) !== null) {
            const position = match.index;
            const onchainSegment = onchainCode.substr(position, 64);
            const localSegment = match[0];
            if (onchainSegment !== localSegment && /^[0-9a-f]{64}$/i.test(onchainSegment)) {
                if (onchainSegment.startsWith('000000000000000000000000')) {
                    const address = onchainSegment.substr(24, 40);
                    if (address !== '0000000000000000000000000000000000000000') {
                        const alreadyExists = matches.some(m => m.address === address && m.position === position);
                        if (!alreadyExists) {
                            matches.push({
                                position: position,
                                length: 64,
                                onchainValue: onchainSegment,
                                localValue: localSegment,
                                type: "address",
                                address: address,
                                description: `${param.name}(${param.type}): 0x${address}`
                            });
                        }
                    }
                }
            }
        }
        return matches;
    }
    /**
     * 查找数值参数
     */
    findUintParams(onchainCode, localCode, param) {
        const matches = [];
        const bitSize = param.type === 'uint' ? 256 : parseInt(param.type.replace('uint', ''));
        const hexLength = bitSize / 4;
        const zeroPattern = new RegExp(`0{${hexLength}}`, 'g');
        let match;
        while ((match = zeroPattern.exec(localCode)) !== null) {
            const position = match.index;
            const onchainSegment = onchainCode.substr(position, hexLength);
            if (onchainSegment !== match[0] &&
                new RegExp(`^[0-9a-f]{${hexLength}}$`, 'i').test(onchainSegment)) {
                try {
                    const value = BigInt('0x' + onchainSegment);
                    matches.push({
                        position: position,
                        length: hexLength,
                        onchainValue: onchainSegment,
                        localValue: match[0],
                        type: param.type,
                        description: `${param.name}(${param.type}): ${value.toString()}`
                    });
                }
                catch (e) {
                    // 忽略无法解析的值
                }
            }
        }
        return matches;
    }
    /**
     * 回退分析方法
     */
    fallbackAnalyze(onchainCode, localCode) {
        const wethAddress = 'c02aaa39b223fe8d0a0e5c4f27ead9083c756cc2';
        const zeroAddress = '0000000000000000000000000000000000000000';
        const onchainNormalized = onchainCode.replace(new RegExp(wethAddress, 'g'), zeroAddress);
        if (onchainNormalized === localCode) {
            return {
                isConstructorDiff: true,
                reason: "Constructor参数差异: WETH地址",
                differences: [{ description: `WETH地址: 0x${wethAddress}` }],
                diffCount: 40
            };
        }
        return {
            isConstructorDiff: false,
            reason: "未知代码差异"
        };
    }
    /**
     * 标准化bytecode（移除metadata）
     */
    normalizeBytecode(bytecode) {
        let code = bytecode;
        if (code.startsWith("0x")) {
            code = code.slice(2);
        }
        const metadataMarker = 'a264697066735822';
        const metadataPos = code.indexOf(metadataMarker);
        if (metadataPos > 0) {
            code = code.slice(0, metadataPos);
        }
        return code.toLowerCase();
    }
    /**
     * 比较两个bytecode
     */
    compareBytecode(onchainBytecode, localBytecode, abi = null) {
        const onchainNormalized = this.normalizeBytecode(onchainBytecode);
        const localNormalized = this.normalizeBytecode(localBytecode);
        if (onchainNormalized === localNormalized) {
            return { matches: true, reason: "完全匹配" };
        }
        const constructorCheck = this.checkConstructorParamsDifference(onchainNormalized, localNormalized, abi);
        if (constructorCheck.isConstructorDiff) {
            return {
                matches: true,
                reason: constructorCheck.reason,
                constructorDetails: constructorCheck.differences
            };
        }
        if (onchainNormalized.startsWith(localNormalized)) {
            return { matches: true, reason: "前缀匹配（可能包含constructor参数）" };
        }
        if (localNormalized.startsWith(onchainNormalized)) {
            return { matches: true, reason: "链上代码是本地代码的前缀" };
        }
        return { matches: false, reason: "代码存在显著差异" };
    }
    /**
     * 检查单个合约
     */
    async checkContract(contractInfo) {
        const result = {
            contract: contractInfo.name,
            contractName: contractInfo.name,
            network: contractInfo.network,
            address: contractInfo.address,
            matches: false,
            error: null,
            reason: "",
            onChainBytecodeLength: 0,
            localBytecodeLength: 0
        };
        try {
            const onchainBytecode = await this.getOnchainBytecode(contractInfo.address, contractInfo.network);
            result.onChainBytecodeLength = onchainBytecode.length;
            const localData = await this.getLocalBytecode(contractInfo.name);
            result.localBytecodeLength = localData.bytecode.length;
            const comparison = this.compareBytecode(onchainBytecode, localData.bytecode, localData.abi);
            result.matches = comparison.matches;
            result.reason = comparison.reason;
        }
        catch (error) {
            result.error = error.message;
        }
        return result;
    }
    /**
     * 检查指定网络的合约
     */
    async checkNetworkContracts(networkName) {
        if (!this.addressData[networkName]) {
            throw new Error(`No contracts found for network: ${networkName}`);
        }
        const results = [];
        const contracts = this.addressData[networkName];
        for (const [contractName, address] of Object.entries(contracts)) {
            const contractInfo = {
                name: contractName,
                address: address,
                network: networkName
            };
            const result = await this.checkContract(contractInfo);
            results.push(result);
        }
        return results;
    }
    /**
     * 检查指定合约（跨所有网络）
     */
    async checkSpecificContract(contractName) {
        const results = [];
        for (const [networkName, contracts] of Object.entries(this.addressData)) {
            if (contracts[contractName]) {
                const contractInfo = {
                    name: contractName,
                    address: contracts[contractName],
                    network: networkName
                };
                const result = await this.checkContract(contractInfo);
                results.push(result);
            }
        }
        if (results.length === 0) {
            throw new Error(`Contract ${contractName} not found on any network`);
        }
        return results;
    }
    /**
     * 检查所有合约
     */
    async checkAllContracts() {
        const results = [];
        for (const network of Object.keys(this.addressData)) {
            try {
                const networkResults = await this.checkNetworkContracts(network);
                results.push(...networkResults);
            }
            catch (error) {
                console.log(`⚠️ Skipping network ${network}: ${error.message}`);
            }
        }
        return results;
    }
    /**
     * 生成以network为key，contractName为二级key的结果结构
     */
    generateNetworkContractResults(results) {
        const networkResults = {};
        results.forEach(result => {
            const network = result.network;
            const contractName = result.contractName;
            if (!networkResults[network]) {
                networkResults[network] = {};
            }
            networkResults[network][contractName] = {
                contract: result.contract,
                address: result.address,
                matches: result.matches,
                error: result.error,
                reason: result.reason,
                onChainBytecodeLength: result.onChainBytecodeLength,
                localBytecodeLength: result.localBytecodeLength
            };
        });
        return networkResults;
    }
}
//# sourceMappingURL=bytecodeChecker.js.map