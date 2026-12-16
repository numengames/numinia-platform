/** One address per thing of a room: its slug, made unique inside the room. */
export function direcciones(): (base: string) => string {
  const taken = new Set<string>();
  return (base: string): string => {
    const root = base.slice(0, 60).replace(/-$/, '') || 'pieza';
    let id = root;
    for (let n = 2; taken.has(id); n += 1) id = `${root.slice(0, 56)}-${n}`;
    taken.add(id);
    return id;
  };
}
