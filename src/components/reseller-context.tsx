"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { request } from "@/lib/data";
import { useI18n } from "@/lib/i18n";
import { ResellerOperation, type OperationKind } from "@/lib/reseller-operation";

export type ResellerServices = {
  request: typeof request;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem">;
  lock: <T>(name: string, run: () => Promise<T>) => Promise<T>;
};
export const defaultResellerServices: ResellerServices = {
  request,
  storage: {
    getItem: (key) => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
    removeItem: (key) => localStorage.removeItem(key),
  },
  lock: async (name, run) => {
    if (!navigator.locks)
      throw new Error(
        "This browser cannot safely recover payments. Please use a supported browser.",
      );
    return navigator.locks.request(name, run);
  },
};
export const ResellerServicesContext = createContext(defaultResellerServices);
export function useResellerRead<T>(path: string | null): {
  data?: T;
  loading: boolean;
  error?: string;
  refetch: () => Promise<T | undefined>;
} {
  const services = useContext(ResellerServicesContext);
  const { language } = useI18n();
  const key = `${language}:${path}`;
  const current = useRef(key);
  current.current = key;
  const alive = useRef(true);
  const sequence = useRef(0);
  const [state, setState] = useState<{ key: string; data?: T; loading: boolean; error?: string }>({
    key,
    loading: !!path,
  });
  const refetch = useCallback(async () => {
    if (!path) return;
    const id = ++sequence.current;
    setState((previous) => ({ ...previous, loading: true, error: undefined }));
    try {
      const data = await services.request<T>(path, {
        headers: { "Accept-Language": language, "X-Client-Version": "1.0.97" },
      });
      if (alive.current && current.current === key && id === sequence.current)
        setState({ key, data, loading: false });
      return current.current === key && alive.current ? data : undefined;
    } catch (error) {
      if (alive.current && current.current === key && id === sequence.current)
        setState((previous) => ({
          ...previous,
          key,
          loading: false,
          error: error instanceof Error ? error.message : "Unable to load. Please try again.",
        }));
    }
  }, [path, language, key, services]);
  useEffect(() => {
    alive.current = true;
    void refetch();
    return () => {
      alive.current = false;
    };
  }, [refetch]);
  return { ...(state.key === key ? state : { loading: !!path }), refetch };
}
export function useResellerOperation(kind: OperationKind, accountKey: string) {
  const services = useContext(ResellerServicesContext);
  const [client, setClient] = useState<ResellerOperation>();
  useEffect(() => {
    const next = new ResellerOperation({ accountKey, kind, ...services });
    setClient(next);
    void next.initialize();
    return () => next.dispose();
  }, [accountKey, kind, services]);
  return client;
}
export function useOperationState(client: ResellerOperation) {
  return useSyncExternalStore(client.subscribe, client.getSnapshot, client.getSnapshot);
}
