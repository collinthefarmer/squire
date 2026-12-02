export function getFromMap<K, V>(map: Map<K, V>, key: K): V | undefined {
    return map.get(key);
}

export function setInMap<K, V>(map: Map<K, V>, key: K, value: V): Map<K, V> {
    return new Map([...map, [key, value]]);
}

export function updateInMap<K, V>(
    map: Map<K, V>,
    key: K,
    updater: (value: V) => V,
): Map<K, V> {
    const value = map.get(key);
    if (!value) {
        return map;
    }

    return new Map([...map, [key, updater(value)]]);
}

export function removeFromMap<K, V>(map: Map<K, V>, key: K): Map<K, V> {
    const updated = new Map(map);
    updated.delete(key);
    return updated;
}

export function getAllFromMap<K, V>(map: Map<K, V>): V[] {
    return Array.from(map.values());
}

export function mergeObject<T extends Record<string, any>>(
    obj: T,
    updates: Partial<T>,
): T {
    return { ...obj, ...updates };
}
