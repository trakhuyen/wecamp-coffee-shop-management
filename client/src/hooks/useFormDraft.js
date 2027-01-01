import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Builds a consistent sessionStorage key: `draft:<formType>:<id | "new">`.
 */
export function buildDraftKey(formType, id = 'new') {
  const normalizedId = id === null || id === undefined || id === '' ? 'new' : String(id);
  return `draft:${formType}:${normalizedId}`;
}

function getSessionStorage() {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Storage access blocked by browser privacy settings.
  }
  return null;
}

function isNonSerializable(value) {
  if (typeof value === 'function' || typeof value === 'symbol') return true;
  if (typeof File !== 'undefined' && value instanceof File) return true;
  if (typeof Blob !== 'undefined' && value instanceof Blob) return true;
  if (typeof FileList !== 'undefined' && value instanceof FileList) return true;
  if (typeof Element !== 'undefined' && value instanceof Element) return true;
  return false;
}

/**
 * Produces a JSON-safe clone: converts Date to ISO string and strips File/Blob/functions.
 */
export function sanitizeForDraft(value, omitFields = [], isRoot = true) {
  if (value === null || value === undefined) return value;
  if (isNonSerializable(value)) return undefined;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => {
      const clean = sanitizeForDraft(item, omitFields, false);
      return clean === undefined ? null : clean;
    });
  }

  const omitSet = isRoot && omitFields.length > 0 ? new Set(omitFields) : null;
  const output = {};
  Object.entries(value).forEach(([key, val]) => {
    if (omitSet?.has(key)) return;
    const clean = sanitizeForDraft(val, omitFields, false);
    if (clean !== undefined) {
      output[key] = clean;
    }
  });
  return output;
}

export function readDraft(key) {
  const storage = getSessionStorage();
  if (!storage || !key) return null;
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      storage.removeItem(key);
      return null;
    }
    return parsed;
  } catch {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore cleanup errors.
    }
    return null;
  }
}

function writeDraftRaw(key, serializedJson) {
  const storage = getSessionStorage();
  if (!storage || !key) return;
  try {
    storage.setItem(key, serializedJson);
  } catch {
    // Ignore QuotaExceededError or private mode errors.
  }
}

export function removeDraft(key) {
  const storage = getSessionStorage();
  if (!storage || !key) return;
  try {
    storage.removeItem(key);
  } catch {
    // Ignore storage removal errors.
  }
}

/**
 * Ensures a restored select/dropdown ID still exists in loaded options (e.g. if deleted in another tab).
 */
export function sanitizeSelectValue(
  value,
  options,
  { loaded = true, getOptionId = (option) => option?.id ?? option?._id } = {},
) {
  if (value === null || value === undefined || value === '') return '';
  if (!loaded || !Array.isArray(options)) return value;
  const exists = options.some((option) => {
    const id = getOptionId(option);
    return id !== null && id !== undefined && String(id) === String(value);
  });
  return exists ? value : '';
}

function mergeDraftWithInitial(initialValues, savedDraft, omitFields = []) {
  if (!initialValues || typeof initialValues !== 'object' || Array.isArray(initialValues)) {
    return savedDraft;
  }
  const omitSet = omitFields.length > 0 ? new Set(omitFields) : null;
  const merged = { ...initialValues };
  Object.entries(savedDraft).forEach(([key, val]) => {
    if (omitSet?.has(key)) return;
    merged[key] = val;
  });
  return merged;
}

/**
 * Persists unsaved form state in sessionStorage (`draft:<formType>:<id | "new">`).
 *
 * - Waits until `open && isReady` before hydrating or enabling auto-save (prevents race conditions on Edit).
 * - Avoids overwriting saved drafts with initial empty render state.
 * - Debounces writes and flushes pending edits on unmount / temporary modal close.
 * - Deletes draft ONLY when `clearDraft()` (submit/cancel) or `discardDraft()` is explicitly called.
 */
export default function useFormDraft({
  formType,
  id = 'new',
  open = true,
  isReady = true,
  initialValues,
  values,
  setValues,
  onReset,
  omitFields = [],
  debounceMs = 250,
}) {
  const storageKey = buildDraftKey(formType, id);
  const active = Boolean(open && isReady);

  const [isRestored, setIsRestored] = useState(false);

  const initialValuesRef = useRef(initialValues);
  initialValuesRef.current = initialValues;

  const valuesRef = useRef(values);
  valuesRef.current = values;

  const setValuesRef = useRef(setValues);
  setValuesRef.current = setValues;

  const onResetRef = useRef(onReset);
  onResetRef.current = onReset;

  const omitFieldsRef = useRef(omitFields);
  omitFieldsRef.current = omitFields;

  const hydratedKeyRef = useRef(null);
  const lastActiveKeyRef = useRef(null);
  const baselineJsonRef = useRef(null);
  const awaitingHydratedCommitJsonRef = useRef(null);
  const clearedValuesJsonRef = useRef(null);
  const timerRef = useRef(null);
  const pendingWriteRef = useRef(null);

  const cancelTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const commitPayload = useCallback(({ key, json, isBaseline }) => {
    if (!key) return;
    if (isBaseline) {
      removeDraft(key);
    } else {
      writeDraftRaw(key, json);
    }
  }, []);

  const flushPendingWrite = useCallback(() => {
    cancelTimer();
    if (pendingWriteRef.current) {
      commitPayload(pendingWriteRef.current);
      pendingWriteRef.current = null;
    }
  }, [cancelTimer, commitPayload]);

  // Flush any debounced edits if the component unmounts (e.g. route change).
  useEffect(
    () => () => {
      flushPendingWrite();
    },
    [flushPendingWrite],
  );

  // Hydrate once per active form session / key.
  useEffect(() => {
    if (!active) {
      flushPendingWrite();
      const wasHydrated = hydratedKeyRef.current !== null;
      hydratedKeyRef.current = null;
      awaitingHydratedCommitJsonRef.current = null;
      setIsRestored(false);
      if (!open && wasHydrated && initialValuesRef.current !== undefined) {
        setValuesRef.current(initialValuesRef.current);
      }
      return;
    }

    if (hydratedKeyRef.current === storageKey) return;

    if (hydratedKeyRef.current && hydratedKeyRef.current !== storageKey) {
      flushPendingWrite();
    }

    clearedValuesJsonRef.current = null;
    const base = initialValuesRef.current ?? {};
    const omit = omitFieldsRef.current;
    const baselineJson = JSON.stringify(sanitizeForDraft(base, omit));
    baselineJsonRef.current = baselineJson;

    const saved = readDraft(storageKey);
    let nextValues = base;
    let restored = false;

    if (saved) {
      const merged = mergeDraftWithInitial(base, saved, omit);
      const mergedJson = JSON.stringify(sanitizeForDraft(merged, omit));
      if (mergedJson !== baselineJson) {
        nextValues = merged;
        restored = true;
      } else {
        removeDraft(storageKey);
      }
    }

    const targetJson = restored
      ? JSON.stringify(sanitizeForDraft(nextValues, omit))
      : baselineJson;
    const currentJson = JSON.stringify(sanitizeForDraft(valuesRef.current, omit));

    awaitingHydratedCommitJsonRef.current = currentJson !== targetJson ? targetJson : null;
    hydratedKeyRef.current = storageKey;
    lastActiveKeyRef.current = storageKey;

    setValuesRef.current(nextValues);
    setIsRestored(restored);
  }, [active, open, storageKey, flushPendingWrite]);

  // Debounced auto-save after hydration has committed.
  useEffect(() => {
    if (!active || hydratedKeyRef.current !== storageKey) return;

    const currentJson = JSON.stringify(sanitizeForDraft(values, omitFieldsRef.current));

    if (awaitingHydratedCommitJsonRef.current !== null) {
      if (currentJson === awaitingHydratedCommitJsonRef.current) {
        awaitingHydratedCommitJsonRef.current = null;
      }
      return;
    }

    if (clearedValuesJsonRef.current !== null) {
      if (currentJson === clearedValuesJsonRef.current) {
        return;
      }
      clearedValuesJsonRef.current = null;
    }

    const payload = {
      key: storageKey,
      json: currentJson,
      isBaseline: currentJson === baselineJsonRef.current,
    };
    pendingWriteRef.current = payload;

    cancelTimer();
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (pendingWriteRef.current === payload) {
        commitPayload(payload);
        pendingWriteRef.current = null;
      }
    }, debounceMs);
  }, [active, storageKey, values, debounceMs, cancelTimer, commitPayload]);

  /**
   * Call on successful submit or explicit Cancel button click.
   */
  const clearDraft = useCallback(() => {
    cancelTimer();
    pendingWriteRef.current = null;
    clearedValuesJsonRef.current = JSON.stringify(
      sanitizeForDraft(valuesRef.current, omitFieldsRef.current),
    );
    const targetKey = hydratedKeyRef.current || lastActiveKeyRef.current || storageKey;
    removeDraft(targetKey);
    setIsRestored(false);
  }, [cancelTimer, storageKey]);

  /**
   * Call when the user clicks "Discard draft" while keeping the form open.
   */
  const discardDraft = useCallback(() => {
    cancelTimer();
    pendingWriteRef.current = null;
    clearedValuesJsonRef.current = null;

    const base = initialValuesRef.current ?? {};
    const baselineJson = JSON.stringify(sanitizeForDraft(base, omitFieldsRef.current));
    baselineJsonRef.current = baselineJson;

    const currentJson = JSON.stringify(
      sanitizeForDraft(valuesRef.current, omitFieldsRef.current),
    );
    awaitingHydratedCommitJsonRef.current =
      currentJson !== baselineJson ? baselineJson : null;

    const targetKey = hydratedKeyRef.current || lastActiveKeyRef.current || storageKey;
    removeDraft(targetKey);
    setValuesRef.current(base);
    setIsRestored(false);
    onResetRef.current?.();
  }, [cancelTimer, storageKey]);

  return {
    storageKey,
    isRestored,
    clearDraft,
    discardDraft,
  };
}
