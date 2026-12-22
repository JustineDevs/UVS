export function withinPublicReadDeadline<T>(
  read: Promise<T>,
  fallback: T,
  timeoutMs = 1_500,
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), timeoutMs);
  });
  return Promise.race([read, deadline]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}
