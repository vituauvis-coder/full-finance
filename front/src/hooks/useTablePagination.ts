import { useEffect, useMemo, useRef, useState } from 'react';
import { readBrandTablePageSize, writeBrandTablePageSize } from '../app/appBrand';
import {
    MOVEMENT_LEDGER_PAGE_SIZE_KEY,
    TABLE_PAGE_SIZE_CHANGED_EVENT,
    TABLE_PAGE_SIZES,
    type TablePageSizeChangedDetail,
    parseTablePageSize,
    tableSliceRange
} from '../lib/tablePagination';

const LEGACY_EXPENSES_TAB_PAGE_SIZE_KEYS = [
    'expenses-tab-essential',
    'expenses-tab-invoices',
    'expenses-tab-other',
    'expenses-tab-cofrinhos'
] as const;

const LEGACY_GAINS_TAB_PAGE_SIZE_KEYS = ['gains-tab-category', 'gains-tab-estorno'] as const;

function readInitialTablePageSize(storageKey: string, defaultPageSize: number): number {
    const current = readBrandTablePageSize(storageKey);
    if (current != null) return parseTablePageSize(current, defaultPageSize);

    const legacyKeys =
        storageKey === MOVEMENT_LEDGER_PAGE_SIZE_KEY.expenses
            ? LEGACY_EXPENSES_TAB_PAGE_SIZE_KEYS
            : storageKey === MOVEMENT_LEDGER_PAGE_SIZE_KEY.gains
              ? LEGACY_GAINS_TAB_PAGE_SIZE_KEYS
              : [];

    for (const legacyKey of legacyKeys) {
        const old = readBrandTablePageSize(legacyKey);
        if (old == null) continue;
        const parsed = parseTablePageSize(old, defaultPageSize);
        writeBrandTablePageSize(storageKey, String(parsed));
        return parsed;
    }

    return defaultPageSize;
}

export function useTablePagination(total: number, storageKey: string, defaultPageSize = 25) {
    const [pageSize, setPageSizeState] = useState(() => readInitialTablePageSize(storageKey, defaultPageSize));
    const [page, setPage] = useState(1);
    const prevTotal = useRef(total);

    useEffect(() => {
        if (prevTotal.current !== total) {
            prevTotal.current = total;
            setPage(1);
        }
    }, [total]);

    const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);

    useEffect(() => {
        if (page > pageCount) setPage(pageCount);
    }, [page, pageCount]);

    useEffect(() => {
        const handler = (ev: Event) => {
            const detail = (ev as CustomEvent<TablePageSizeChangedDetail>).detail;
            if (!detail || detail.storageKey !== storageKey) return;
            setPageSizeState((prev) => (prev === detail.pageSize ? prev : detail.pageSize));
            setPage(1);
        };
        window.addEventListener(TABLE_PAGE_SIZE_CHANGED_EVENT, handler);
        return () => window.removeEventListener(TABLE_PAGE_SIZE_CHANGED_EVENT, handler);
    }, [storageKey]);

    const { start, end } = useMemo(
        () => tableSliceRange(page, pageSize, total),
        [page, pageSize, total]
    );

    const setPageSize = (size: number) => {
        const next = (TABLE_PAGE_SIZES as readonly number[]).includes(size) ? size : 25;
        setPageSizeState(next);
        writeBrandTablePageSize(storageKey, String(next));
        setPage(1);
    };

    return {
        page,
        pageSize,
        pageCount,
        start,
        end,
        setPage,
        setPageSize,
        next: () => setPage((p) => Math.min(pageCount, p + 1)),
        prev: () => setPage((p) => Math.max(1, p - 1))
    };
}