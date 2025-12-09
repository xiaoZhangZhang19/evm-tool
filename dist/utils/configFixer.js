import fs from "fs-extra";
import path from "path";
import chalk from "chalk";
import prompts from "prompts";
/**
 * 所有可检测和修复的配置问题
 */
const CONFIG_ISSUES = [
    {
        pattern: /import\s+\{\s*HardhatUserConfig\s*\}\s+from\s+["']hardhat\/config["']/g,
        fix: () => 'import type { HardhatUserConfig } from "hardhat/config"',
        description: "HardhatUserConfig 应使用 type 导入",
        category: "import"
    },
    {
        pattern: /import\s+\{\s*([^}]+)\s*\}\s+from\s+["']hardhat\/types["']/g,
        fix: (match) => {
            // 提取导入的内容
            const importsMatch = match.match(/\{\s*([^}]+)\s*\}/);
            if (!importsMatch)
                return match;
            return `import type { ${importsMatch[1]} } from "hardhat/types"`;
        },
        description: "hardhat/types 导入需要使用 type 关键字",
        category: "import"
    },
    {
        pattern: /import\s+\{\s*([^}]*HardhatUserConfig[^}]*)\s*\}\s+from\s+["']hardhat\/config["']/g,
        fix: (match) => {
            // 提取导入列表
            const importsMatch = match.match(/\{\s*([^}]+)\s*\}/);
            if (!importsMatch)
                return match;
            const imports = importsMatch[1].split(',').map(s => s.trim());
            const typeImports = [];
            const valueImports = [];
            imports.forEach(imp => {
                // 如果包含 Config 或者是类型相关的，归类为 type import
                if (imp.includes('Config') || imp.includes('Type')) {
                    typeImports.push(imp);
                }
                else {
                    valueImports.push(imp);
                }
            });
            let result = '';
            if (typeImports.length > 0) {
                result += `import type { ${typeImports.join(', ')} } from "hardhat/config"`;
            }
            if (valueImports.length > 0) {
                if (result)
                    result += '\n';
                result += `import { ${valueImports.join(', ')} } from "hardhat/config.js"`;
            }
            return result || match;
        },
        description: "混合导入应分离为 type 导入和值导入",
        category: "import"
    }
];
/**
 * 检测 hardhat.config.ts 中的问题
 */
export async function detectConfigIssues(configPath) {
    const actualPath = configPath || findHardhatConfig();
    if (!actualPath || !await fs.pathExists(actualPath)) {
        return { hasIssues: false, issues: [] };
    }
    const content = await fs.readFile(actualPath, "utf-8");
    const foundIssues = [];
    for (const issue of CONFIG_ISSUES) {
        const matches = content.match(issue.pattern);
        if (matches && matches.length > 0) {
            matches.forEach(match => {
                foundIssues.push({
                    description: issue.description,
                    category: issue.category,
                    match
                });
            });
        }
    }
    return {
        hasIssues: foundIssues.length > 0,
        issues: foundIssues
    };
}
/**
 * 查找 hardhat 配置文件
 */
export function findHardhatConfig() {
    const cwd = process.cwd();
    const tsConfig = path.join(cwd, 'hardhat.config.ts');
    const jsConfig = path.join(cwd, 'hardhat.config.js');
    if (fs.existsSync(tsConfig)) {
        return tsConfig;
    }
    else if (fs.existsSync(jsConfig)) {
        return jsConfig;
    }
    return null;
}
/**
 * 自动修复配置文件问题
 */
export async function fixConfigIssues(configPath, silent = false) {
    const actualPath = configPath || findHardhatConfig();
    if (!actualPath) {
        if (!silent) {
            console.log(chalk.yellow("\n⚠️  未找到 hardhat.config.ts 或 hardhat.config.js"));
        }
        return false;
    }
    const content = await fs.readFile(actualPath, "utf-8");
    let fixedContent = content;
    let fixCount = 0;
    // 应用所有修复规则
    for (const issue of CONFIG_ISSUES) {
        const matches = fixedContent.match(issue.pattern);
        if (matches && matches.length > 0) {
            fixedContent = fixedContent.replace(issue.pattern, (match) => {
                fixCount++;
                return issue.fix(match);
            });
        }
    }
    if (fixCount === 0) {
        if (!silent) {
            console.log(chalk.blue("\nℹ️  配置文件无需修复"));
        }
        return true;
    }
    // 备份原文件
    const backupPath = actualPath + '.backup';
    await fs.copy(actualPath, backupPath);
    try {
        await fs.writeFile(actualPath, fixedContent, "utf-8");
        if (!silent) {
            console.log(chalk.green(`\n✅ 已自动修复 ${fixCount} 个问题`));
            console.log(chalk.gray(`   原文件已备份至: ${path.basename(backupPath)}`));
        }
        return true;
    }
    catch (error) {
        // 修复失败，恢复备份
        await fs.copy(backupPath, actualPath);
        await fs.remove(backupPath);
        if (!silent) {
            console.error(chalk.red("❌ 修复失败，已恢复原文件"));
        }
        return false;
    }
}
/**
 * 检测并询问用户是否修复
 */
export async function detectAndFixWithPrompt() {
    const configPath = findHardhatConfig();
    if (!configPath) {
        console.log(chalk.yellow("\n⚠️  未找到 hardhat.config.ts 或 hardhat.config.js"));
        return false;
    }
    const detection = await detectConfigIssues(configPath);
    if (!detection.hasIssues) {
        console.log(chalk.blue("\nℹ️  配置文件检查通过，无需修复"));
        return true;
    }
    // 显示发现的问题
    console.log(chalk.yellow(`\n⚠️  在 ${path.basename(configPath)} 中检测到 ${detection.issues.length} 个问题：\n`));
    // 按类别分组显示
    const issuesByCategory = detection.issues.reduce((acc, issue) => {
        if (!acc[issue.category])
            acc[issue.category] = [];
        acc[issue.category].push(issue);
        return acc;
    }, {});
    let index = 1;
    for (const [category, issues] of Object.entries(issuesByCategory)) {
        console.log(chalk.cyan(`  ${category.toUpperCase()} 问题：`));
        for (const issue of issues) {
            console.log(chalk.yellow(`    ${index}. ${issue.description}`));
            console.log(chalk.gray(`       ${issue.match.substring(0, 60)}${issue.match.length > 60 ? '...' : ''}`));
            index++;
        }
        console.log();
    }
    // 询问是否修复
    const { shouldFix } = await prompts({
        type: "confirm",
        name: "shouldFix",
        message: "是否自动修复这些问题？",
        initial: true
    });
    if (!shouldFix) {
        console.log(chalk.blue("\n💡 您可以手动修复，或稍后运行 'npx evm-tool fix'\n"));
        return false;
    }
    // 执行修复
    return await fixConfigIssues(configPath);
}
/**
 * 显示手动修复指南
 */
export function showManualFixGuide() {
    console.log(chalk.cyan('\n💡 手动修复指南：\n'));
    console.log(chalk.white('问题：hardhat.config.ts 中的导入语句与当前环境不兼容\n'));
    console.log(chalk.yellow('方案 1：使用 type 导入（推荐）'));
    console.log(chalk.gray('  将 hardhat.config.ts 中的：'));
    console.log(chalk.red('  import { HardhatUserConfig } from "hardhat/config"'));
    console.log(chalk.gray('  改为：'));
    console.log(chalk.green('  import type { HardhatUserConfig } from "hardhat/config"\n'));
    console.log(chalk.yellow('方案 2：使用 CommonJS'));
    console.log(chalk.gray('  将 hardhat.config.ts 重命名为 hardhat.config.js'));
    console.log(chalk.gray('  并使用 require 语法：'));
    console.log(chalk.green('  const { task } = require("hardhat/config");\n'));
    console.log(chalk.yellow('方案 3：运行自动修复'));
    console.log(chalk.green('  npx evm-tool fix\n'));
}
/**
 * 检查是否是 hardhat config 导入错误
 */
export function isHardhatConfigImportError(error) {
    const message = error.message || '';
    return ((message.includes('Cannot find module') &&
        message.includes('hardhat/config') &&
        (message.includes('Did you mean') || message.includes('.js')))
        ||
            (message.includes('Directory import') &&
                message.includes('hardhat/types') &&
                message.includes('is not supported'))
        ||
            (message.includes('ERR_UNSUPPORTED_DIR_IMPORT') &&
                message.includes('hardhat')));
}
//# sourceMappingURL=configFixer.js.map
//# sourceMappingURL=configFixer.js.map