import chalk from 'chalk';
/**
 * 打印检查结果摘要
 */
export function printSummary(results) {
    console.log('\n' + '='.repeat(80));
    console.log(chalk.bold.cyan('字节码检查报告'));
    console.log('='.repeat(80));
    const matches = results.filter(r => r.matches && !r.error);
    const mismatches = results.filter(r => !r.matches && !r.error);
    const errors = results.filter(r => r.error);
    console.log(`\n${chalk.bold('总计检查:')} ${results.length}`);
    console.log(`${chalk.green('✓ 匹配:')} ${matches.length}`);
    console.log(`${chalk.red('✗ 不匹配:')} ${mismatches.length}`);
    console.log(`${chalk.yellow('⚠ 错误:')} ${errors.length}`);
    if (mismatches.length > 0) {
        console.log('\n' + chalk.red.bold('❌ 不匹配的合约:'));
        console.log('-'.repeat(80));
        mismatches.forEach(result => {
            console.log(chalk.red(`\n${result.contract} (${result.network})`));
            console.log(`  地址: ${chalk.gray(result.address)}`);
            console.log(`  原因: ${result.reason}`);
            console.log(`  链上字节码长度: ${result.onChainBytecodeLength}`);
            console.log(`  本地字节码长度: ${result.localBytecodeLength}`);
        });
    }
    if (matches.length > 0) {
        console.log('\n' + chalk.green.bold('✅ 匹配的合约:'));
        console.log('-'.repeat(80));
        matches.forEach(result => {
            console.log(chalk.green(`${result.contract} (${result.network}): ${result.reason}`));
        });
    }
    if (errors.length > 0) {
        console.log('\n' + chalk.yellow.bold('⚠ 错误:'));
        console.log('-'.repeat(80));
        errors.forEach(result => {
            console.log(chalk.yellow(`${result.contract} (${result.network}): ${result.error}`));
        });
    }
    console.log('\n' + '='.repeat(80) + '\n');
}
/**
 * 打印进度信息
 */
export function printProgress(message, type = 'info') {
    const icons = {
        info: chalk.cyan('ℹ'),
        success: chalk.green('✓'),
        error: chalk.red('✗'),
        warning: chalk.yellow('⚠')
    };
    console.log(`${icons[type]} ${message}`);
}
/**
 * 打印配置信息
 */
export function printConfig(config, configPath) {
    console.log(chalk.cyan('\n配置文件:'), chalk.gray(configPath));
    console.log(chalk.cyan('网络数量:'), Object.keys(config).length);
    for (const [network, contracts] of Object.entries(config)) {
        const contractCount = Object.keys(contracts).length;
        console.log(chalk.cyan(`  - ${network}:`), `${contractCount} 个合约`);
    }
    console.log();
}
//# sourceMappingURL=output.js.map
//# sourceMappingURL=output.js.map