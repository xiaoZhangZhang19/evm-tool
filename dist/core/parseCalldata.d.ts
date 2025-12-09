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
export declare function parseCalldata(input: any): Promise<{
    success: boolean;
    to: any;
    contractName: any;
    functionName: string;
    functionSignature: string;
    selector: string;
    args: {
        name: string;
        type: string;
        value: any;
        formattedValue: any;
    }[];
    rawCalldata: any;
    error?: undefined;
} | {
    success: boolean;
    to: any;
    contractName: any;
    functionName: string;
    functionSignature: string;
    selector: any;
    args: any[];
    rawCalldata: any;
    error: any;
}>;
/**
 * 从 JSON 文件解析 calldata
 */
export declare function parseCalldataFromFile(filePath: any): Promise<{
    success: boolean;
    to: any;
    contractName: any;
    functionName: string;
    functionSignature: string;
    selector: string;
    args: {
        name: string;
        type: string;
        value: any;
        formattedValue: any;
    }[];
    rawCalldata: any;
    error?: undefined;
} | {
    success: boolean;
    to: any;
    contractName: any;
    functionName: string;
    functionSignature: string;
    selector: any;
    args: any[];
    rawCalldata: any;
    error: any;
}>;
/**
 * 批量解析多个 calldata
 */
export declare function parseMultipleCalldata(inputs: any): Promise<any[]>;
//# sourceMappingURL=parseCalldata.d.ts.map