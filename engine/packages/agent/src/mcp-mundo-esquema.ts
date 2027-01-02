// mcp-mundo-esquema: how the bridge's tools spell their arguments (JSON Schema): a number with its range and a closed object.
export const num = (description: string, minimum?: number, maximum?: number) => ({ type: "number", description, ...(minimum !== undefined ? { minimum } : {}), ...(maximum !== undefined ? { maximum } : {}) });
export const obj = (properties: Record<string, Record<string, unknown>>, required: string[] = []) => ({ type: "object" as const, properties, required, additionalProperties: false });
