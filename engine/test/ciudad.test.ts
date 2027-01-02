// t_5cff4f06: the corner button that leaves the world for the city, with no browser (apps/plaza/ciudad-logica.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { CITY_WAIT_MS, cityDeparture, urlCiudad } from "../apps/plaza/ciudad-logica.ts";

test("urlCiudad: an absolute http(s) ciudadUrl passes through unchanged", () => {
  assert.equal(urlCiudad({ ciudadUrl: "https://numinia.com" }), "https://numinia.com");
  assert.equal(urlCiudad({ ciudadUrl: "http://localhost:4000/mundo" }), "http://localhost:4000/mundo");
});

test("urlCiudad: no field, an empty one or a non-http(s) scheme → null (no button)", () => {
  assert.equal(urlCiudad({}), null);
  assert.equal(urlCiudad({ ciudadUrl: "" }), null);
  assert.equal(urlCiudad({ ciudadUrl: "   " }), null);
  assert.equal(urlCiudad({ ciudadUrl: 7 }), null);
  assert.equal(urlCiudad({ ciudadUrl: "javascript:alert(1)" }), null);
  assert.equal(urlCiudad({ ciudadUrl: "not a url" }), null);
});

test("urlCiudad: never throws on a strange input", () => {
  assert.equal(urlCiudad(null), null);
  assert.equal(urlCiudad(undefined), null);
  assert.equal(urlCiudad("https://numinia.com"), null); // a string, not the settings object
});

const probe = (navigate = (): void => {}) => {
  const log: string[] = [];
  const departure = cityDeparture({ navigate: () => { log.push("navigate"); navigate(); }, opening: () => log.push("opening"), stillHere: () => log.push("stillHere") });
  return { log, departure };
};

test("cityDeparture: answers at once and reports only if the page is still here after the wait", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { log, departure } = probe();
  departure.go();
  assert.deepEqual(log, ["opening", "navigate"]);
  t.mock.timers.tick(CITY_WAIT_MS - 1);
  assert.equal(log.length, 2);
  t.mock.timers.tick(1);
  assert.deepEqual(log, ["opening", "navigate", "stillHere"]);
});

test("cityDeparture: leaving the page drops the report, and pressing again gives one report", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const left = probe();
  left.departure.go(); left.departure.cancel();
  const twice = probe();
  twice.departure.go(); t.mock.timers.tick(1000); twice.departure.go();
  t.mock.timers.tick(CITY_WAIT_MS * 2);
  assert.equal(left.log.includes("stillHere"), false);
  assert.equal(twice.log.filter((x) => x === "stillHere").length, 1);
});

test("cityDeparture: a navigation that throws is reported straight away, once", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { log, departure } = probe(() => { throw new Error("blocked"); });
  departure.go();
  t.mock.timers.tick(CITY_WAIT_MS);
  assert.deepEqual(log, ["opening", "navigate", "stillHere"]);
});
