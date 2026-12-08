import { useEffect, useState, useSyncExternalStore } from "react";

export const FONT = "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif";

/** 아주 작은 상태 저장소 (React 밖에서도 읽고 쓸 수 있음) */
export const createStore = (initial) => {
    let state = initial;
    const subs = new Set();
    return {
        get: () => state,
        set: (value) => {
            state = typeof value === "function" ? value(state) : value;
            subs.forEach(fn => fn());
        },
        subscribe: (fn) => {
            subs.add(fn);
            return () => subs.delete(fn);
        },
    };
};

export const useStore = (store) => useSyncExternalStore(store.subscribe, store.get);

/**
 * 게임 상태를 주기적으로 읽어서 다시 그림
 * @template T
 * @param {() => T} select
 * @param {number} [interval] ms
 * @returns {T}
 */
export const usePoll = (select, interval = 150) => {
    const [value, setValue] = useState(select);
    useEffect(() => {
        setValue(select());
        const timer = setInterval(() => setValue(select()), interval);
        return () => clearInterval(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [interval]);
    return value;
};

// ------------------------------------------------------------ 창 열기·닫기

/** 열린 창 이름 → 창에 넘긴 값 (true 또는 NPC 정보 등) */
export const windowStore = createStore({});

export const openWindow = (name, data = true) => windowStore.set(s => ({ ...s, [name]: data }));
export const closeWindow = (name) => windowStore.set(s => {
    const next = { ...s };
    delete next[name];
    return next;
});
export const toggleWindow = (name) => (windowStore.get()[name] ? closeWindow(name) : openWindow(name));
export const useWindow = (name) => useStore(windowStore)[name];

// 게임(Game.toggleWindow)이 보내는 신호
window.addEventListener("jewel:window", (e) => {
    const { name, action, data } = e.detail || {};
    if (name === "all" && action === "close") windowStore.set({});
    else if (action === "open") openWindow(name, data ?? true);
    else if (action === "close") closeWindow(name);
    else toggleWindow(name);
});

// ------------------------------------------------------------ 툴팁

export const tooltipStore = createStore(null);
export const showTooltip = (content, x, y) => tooltipStore.set({ content, x, y });
export const hideTooltip = () => tooltipStore.set(null);
