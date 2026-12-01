/** Reads a variable from the environment, or stops with a clear message. */
export function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`${name} is not set. See .env.example.`);
    process.exit(1);
  }
  return value;
}

/** A host name only, for messages: never the user or password. */
export const hostOf = (url: string) => new URL(url).host;
