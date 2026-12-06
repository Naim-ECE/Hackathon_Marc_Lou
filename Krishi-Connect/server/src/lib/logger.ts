const stamp = (): string => new Date().toISOString();

export const logger = {
  info: (...args: unknown[]): void => console.log(stamp(), "[info]", ...args),
  warn: (...args: unknown[]): void => console.warn(stamp(), "[warn]", ...args),
  error: (...args: unknown[]): void => console.error(stamp(), "[error]", ...args),
};
