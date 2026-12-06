// Y8: a tela pode apagar depois de 15 minutos sem mexer no treino.
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IDLE_SCREEN_MS, useIdle } from './use-idle';

describe('Y8: parado no treino', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('15 minutos sem toque deixam parado; um toque volta na hora e a conta recomeça', () => {
    const { result } = renderHook(() => useIdle(IDLE_SCREEN_MS, false));
    act(() => { vi.advanceTimersByTime(IDLE_SCREEN_MS - 1000); });
    expect(result.current).toBe(false);
    act(() => { window.dispatchEvent(new Event('pointerdown')); });
    act(() => { vi.advanceTimersByTime(IDLE_SCREEN_MS - 1000); });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toBe(true);
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown')); });
    expect(result.current).toBe(false);
  });

  it('com o descanso correndo nunca fica parado; quando ele acaba, conta do zero', () => {
    const { result, rerender } = renderHook(({ busy }) => useIdle(IDLE_SCREEN_MS, busy), { initialProps: { busy: true } });
    act(() => { vi.advanceTimersByTime(IDLE_SCREEN_MS * 2); });
    expect(result.current).toBe(false);
    rerender({ busy: false });
    act(() => { vi.advanceTimersByTime(IDLE_SCREEN_MS - 1000); });
    expect(result.current).toBe(false);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(result.current).toBe(true);
  });
});
