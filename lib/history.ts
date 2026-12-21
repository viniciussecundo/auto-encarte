/**
 * Histórico para desfazer/refazer. Alterações seguidas em menos de `gap` ms (arrastar,
 * digitar) viram um passo só. Trocar de documento zera o histórico.
 */
export function createHistory<T>(same: (a: T, b: T) => boolean, gap = 600, limit = 60) {
  let past: T[] = [],
    future: T[] = [],
    last: T | null = null,
    at = 0,
    skip = false,
    version = 0;
  const subs = new Set<() => void>();
  const emit = () => {
    version++;
    subs.forEach((f) => f());
  };
  return {
    subscribe(f: () => void) {
      subs.add(f);
      return () => {
        subs.delete(f);
      };
    },
    snapshot: () => version,
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    /** Registra o estado atual; chamado a cada mudança do documento. */
    track(value: T | null, now = Date.now()) {
      if (skip) {
        skip = false;
        last = value;
        return;
      }
      if (!value || (last && !same(last, value))) {
        past = [];
        future = [];
      } else if (last && last !== value) {
        if (now - at > gap) {
          past.push(last);
          if (past.length > limit) past.shift();
        }
        at = now;
        future = [];
      }
      last = value;
      emit();
    },
    /**
     * O documento foi salvo e voltou do servidor: troca a cópia atual sem criar um passo
     * (senão o primeiro Desfazer depois de salvar não mudava nada) e sem apagar o Refazer.
     */
    sync(value: T) {
      if (last && same(last, value)) last = value;
    },
    undo(): T | null {
      if (!past.length || !last) return null;
      future.push(last);
      const v = past.pop()!;
      skip = true;
      last = v;
      at = 0;
      emit();
      return v;
    },
    redo(): T | null {
      if (!future.length || !last) return null;
      past.push(last);
      const v = future.pop()!;
      skip = true;
      last = v;
      at = 0;
      emit();
      return v;
    },
  };
}
