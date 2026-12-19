export type FriendlyError = { title: string; message: string; kind: ErrorKind };
export type ErrorKind = 'memory' | 'missing' | 'corrupt' | 'network' | 'disk' | 'unknown';

const errorText = (e: unknown): string =>
  e instanceof Error ? e.message : typeof e === 'string' ? e : JSON.stringify(e);

/** Maps runtime/download errors to messages a user can act on. */
export function toFriendlyError(e: unknown): FriendlyError {
  const raw = errorText(e);
  const t = raw.toLowerCase();

  if (/out of memory|oom|bad_alloc|failed to allocate|cannot allocate|memory/.test(t)) {
    return {
      kind: 'memory',
      title: 'Not enough memory',
      message:
        'The phone ran out of free RAM for this model. Close other apps, lower the context length in Settings, or pick a smaller model.',
    };
  }
  if (/no such file|not found|enoent|does not exist|missing/.test(t)) {
    return {
      kind: 'missing',
      title: 'Model file missing',
      message: 'The model file is not on the phone anymore. Download it again from Models.',
    };
  }
  if (
    /gguf|magic|invalid model|failed to load model|corrupt|checksum|sha-?256|unexpected end/.test(t)
  ) {
    return {
      kind: 'corrupt',
      title: 'Model file is damaged',
      message: 'The model could not be read. Delete it and download it again from Models.',
    };
  }
  if (/network|timeout|timed out|connection|unreachable|offline/.test(t)) {
    return {
      kind: 'network',
      title: 'No connection',
      message: 'This needs internet once (downloads and model list). Chatting works offline.',
    };
  }
  if (/space|enospc|disk|storage/.test(t)) {
    return {
      kind: 'disk',
      title: 'Not enough storage',
      message: 'Free up space on the phone, or delete a model you are not using.',
    };
  }
  return { kind: 'unknown', title: 'Something went wrong', message: raw };
}
