import type { MapVisit, Trip } from '../types';

type AtlasListSnapshot = {
    trips: Trip[];
    visits: MapVisit[];
};

let snapshot: AtlasListSnapshot | null = null;

export function readAtlasListCache(): AtlasListSnapshot | null {
    return snapshot;
}

export function writeAtlasListCache(next: AtlasListSnapshot): void {
    snapshot = next;
}

export function clearAtlasListCache(): void {
    snapshot = null;
}