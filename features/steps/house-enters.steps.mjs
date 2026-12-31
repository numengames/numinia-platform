/**
 * Step definitions for the house (features/house-enters.feature, QA
 * 2026-10-15): the built server — started once, on a free port, with
 * throwaway secrets, DATA_SOURCE being frozen into the build as `fixture` —
 * asked over HTTP with sessions signed by the same secret, as the rank in a
 * session's cookie is the only thing the server takes for the house.
 * Kept in their own file so the shared acceptance.steps.mjs stays untouched.
 */
import { strict as assert } from 'node:assert';
import { AfterAll, Given, Then, When } from '@cucumber/cucumber';
import { startFixtureStore } from '../support/store.mjs';

const ORACLE = `0x${'ab'.repeat(20)}`;
const CITIZEN = `0x${'cd'.repeat(20)}`;
const WALLETS = { Oracle: ORACLE, citizen: CITIZEN };

/** The one server of the run, started by the first scenario that needs it. */
let running = null;

async function startStore() {
  running ??= await startFixtureStore(WALLETS);
  return running;
}

AfterAll(async function () {
  const store = running;
  running = null;
  await store?.stop();
});

async function ask(world, who, path, init = {}) {
  const response = await fetch(`${world.store.origin}${path}`, {
    ...init,
    headers: { cookie: world.store.cookieOf(who), ...init.headers },
  });
  world.reply = { status: response.status, json: await response.json() };
}

/** The id of an organization by its name, as the Oracle's own list gives it. */
async function idOf(world, name) {
  const known = world.store.ids.get(name);
  if (known !== undefined) return known;
  await ask(world, 'Oracle', '/api/saldo');
  const found = world.reply.json.accounts.find((account) => account.name === name);
  assert.ok(found, `the Oracle's list does not name ${name}`);
  world.store.ids.set(name, found.id);
  return found.id;
}

Given('the built store is running with a wallet on the Oracle list', async function () {
  this.store = await startStore();
});

When('the Oracle asks for its accounts', async function () {
  await ask(this, 'Oracle', '/api/saldo');
});

When('a citizen asks for its accounts', async function () {
  await ask(this, 'citizen', '/api/saldo');
});

Then('the answer shows {string} as its own', function (name) {
  assert.equal(this.reply.status, 200);
  const account = this.reply.json.accounts.find((one) => one.name === name);
  assert.ok(account, `${name} is not listed`);
  assert.equal(account.as, undefined, `${name} is marked, and it is its own`);
});

Then("the answer shows {string} and {string} as the house's", function (first, second) {
  for (const name of [first, second]) {
    const account = this.reply.json.accounts.find((one) => one.name === name);
    assert.ok(account, `${name} is not listed`);
    assert.equal(account.as, 'house', `${name} is not marked as the house's`);
  }
});

Then("the answer shows no organization as the house's", function () {
  assert.deepEqual(
    this.reply.json.accounts.filter((account) => account.as !== undefined),
    [],
  );
});

When('the Oracle opens the roles of {string}', async function (name) {
  await ask(this, 'Oracle', `/api/saldo/roles?cuenta=${await idOf(this, name)}`);
});

When('the citizen opens the roles of {string}', async function (name) {
  await ask(this, 'citizen', `/api/saldo/roles?cuenta=${await idOf(this, name)}`);
});

When(
  'the citizen asks for the roles of {string} claiming to be the house in the query',
  async function (name) {
    await ask(this, 'citizen', `/api/saldo/roles?house=true&cuenta=${await idOf(this, name)}`);
  },
);

When(
  'the citizen sends a rename of {string} claiming to be the house in the body',
  async function (name) {
    const body = { action: 'rename', accountId: await idOf(this, name), name: 'Mine', house: true };
    await ask(this, 'citizen', '/api/saldo', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  },
);

Then('the till answers that it acts as the house', function () {
  assert.equal(this.reply.status, 200);
  assert.equal(this.reply.json.roles.as, 'house');
});

Then('the till refuses with {string}', function (problem) {
  assert.equal(this.reply.status, 403);
  assert.deepEqual(this.reply.json.problems, [problem]);
});

Then('the request is refused before the till sees it', function () {
  assert.equal(this.reply.status, 400);
  assert.match(this.reply.json.error, /house/);
});
