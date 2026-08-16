export function matchesPattern(type: string, pattern: string): boolean {
    if (pattern === "*") {
        return true;
    }

    if (pattern.endsWith(".*")) {
        const prefix = pattern.slice(0, -1);
        return type.startsWith(prefix);
    }

    return type === pattern;
}
