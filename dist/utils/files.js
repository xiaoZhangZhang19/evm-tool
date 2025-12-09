import fs from 'fs-extra';
import path from 'path';
/**
 * 查找配置文件
 */
export function findConfigFile(configPath) {
    const cwd = process.cwd();
    // 如果用户指定了配置文件路径
    if (configPath) {
        const absolutePath = path.isAbsolute(configPath) ? configPath : path.join(cwd, configPath);
        if (fs.existsSync(absolutePath)) {
            return absolutePath;
        }
        throw new Error(`配置文件不存在: ${configPath}`);
    }
    // 默认查找位置
    const defaultPaths = [
        path.join(cwd, 'contractInfo.json'),
        path.join(cwd, 'config', 'contractInfo.json'),
        path.join(cwd, 'contracts', 'contractInfo.json'),
    ];
    for (const filePath of defaultPaths) {
        if (fs.existsSync(filePath)) {
            return filePath;
        }
    }
    throw new Error('未找到配置文件 contractInfo.json，请在项目根目录或 config/ 或 contracts/ 目录下创建配置文件，' +
        '或使用 --config 参数指定配置文件路径');
}
/**
 * 读取配置文件
 */
export function readConfigFile(configPath) {
    try {
        const content = fs.readFileSync(configPath, 'utf-8');
        return JSON.parse(content);
    }
    catch (error) {
        throw new Error(`读取配置文件失败: ${error.message}`);
    }
}
/**
 * 保存报告文件
 */
export function saveReport(data, outputPath) {
    const cwd = process.cwd();
    const reportPath = outputPath
        ? (path.isAbsolute(outputPath) ? outputPath : path.join(cwd, outputPath))
        : path.join(cwd, 'bytecode-check-report.json');
    try {
        fs.writeFileSync(reportPath, JSON.stringify(data, null, 2), 'utf-8');
        return reportPath;
    }
    catch (error) {
        throw new Error(`保存报告失败: ${error.message}`);
    }
}
/**
 * 合并报告（增量更新）
 */
export function mergeReports(existingReport, newResults) {
    const merged = { ...existingReport };
    for (const [networkName, networkData] of Object.entries(newResults)) {
        if (!merged[networkName]) {
            merged[networkName] = networkData;
        }
        else {
            const existingNetwork = merged[networkName];
            const newNetwork = networkData;
            merged[networkName] = { ...existingNetwork, ...newNetwork };
        }
    }
    return merged;
}
//# sourceMappingURL=files.js.map
//# sourceMappingURL=files.js.map