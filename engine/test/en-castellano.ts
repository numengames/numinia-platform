// Tests that check the bridge's Spanish import this: the same words a Spanish world reads, whatever language the test world says.
import "../packages/agent/src/castellano.ts";
import { fijarIdioma } from "../packages/agent/src/fuente.ts";

fijarIdioma("es");
// a test that launches the bridge as a child process wants the same words from it
if (!process.env.NODE_OPTIONS?.includes("en-castellano")) process.env.NODE_OPTIONS = `${process.env.NODE_OPTIONS ?? ""} --import ${import.meta.url}`.trim();
