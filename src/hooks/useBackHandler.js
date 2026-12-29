import { useEffect, useRef } from 'react';
import {
  BACK_PRIORITY,
  registerBackHandler,
  unregisterBackHandler,
  updateBackHandler,
} from '../utils/backNavigation';

// 将一个可返回的界面层（抽屉 / 子视图 / Tab）注册到全局返回栈，返回其 handlerIdRef
export function useBackHandler(
  active,
  handler,
  { priority = BACK_PRIORITY.DRAWER, depth = 1 } = {}
) {
  const handlerRef = useRef(handler);
  const idRef = useRef(null);

  useEffect(() => {
    handlerRef.current = handler;
  }, [handler]);

  useEffect(() => {
    if (!active) {
      if (idRef.current) {
        unregisterBackHandler(idRef.current);
        idRef.current = null;
      }
      return undefined;
    }

    const id = registerBackHandler({
      priority,
      depth,
      handler: () => handlerRef.current?.(),
    });
    idRef.current = id;

    return () => {
      unregisterBackHandler(id);
      if (idRef.current === id) {
        idRef.current = null;
      }
    };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (active && idRef.current) {
      updateBackHandler(idRef.current, { priority, depth });
    }
  }, [active, priority, depth]);

  return idRef;
}
