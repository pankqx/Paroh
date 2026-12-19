import { err, type Result } from '../../shared/types/Result';

/**
 * Runs a call to the main process and always gives back a Result. A call that fails outright (the vault was
 * closing, a handler threw) becomes an error to show, instead of a promise nobody catches and a button that
 * silently does nothing.
 */
export async function settle<T>(action: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await action();
  } catch (e) {
    return err(e instanceof Error ? e.message : String(e));
  }
}
