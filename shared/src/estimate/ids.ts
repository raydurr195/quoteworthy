let counter = 0;
/** Dependency-free unique id (no crypto import so it runs in RN, web and Node). */
export function newId(prefix = 'id'): string {
  counter = (counter + 1) % 1_000_000;
  const time = Date.now().toString(36);
  const rand = Math.floor(Math.random() * 0xffffff).toString(36);
  return `${prefix}_${time}${rand}${counter.toString(36)}`;
}
