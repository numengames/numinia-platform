import { expect, test } from '@playwright/test';

/** A published community's calendar needs no card in the till: its page and its .ics answer. */
for (const id of ['vic', 'example-community', 'active-inference']) {
  test(`${id} has its encounters page and its feed`, async ({ request }) => {
    for (const prefix of ['', '/es', '/ja', '/ko', '/pt-br']) {
      const page = await request.get(`${prefix}/communities/${id}/encuentros/`);
      expect(page.status(), `${prefix}/${id}`).toBe(200);
    }
    const feed = await request.get(`/communities/${id}/calendar.ics`);
    expect(feed.status()).toBe(200);
    expect(feed.headers()['content-type']).toContain('text/calendar');
    expect(await feed.text()).toMatch(/^BEGIN:VCALENDAR\r\n/);
  });
}

test('a prepared community and an unknown one have neither', async ({ request }) => {
  for (const id of ['mad-tech-campus', 'no-such-community']) {
    expect((await request.get(`/communities/${id}/encuentros/`)).status(), id).toBe(404);
    expect((await request.get(`/communities/${id}/calendar.ics`)).status(), id).toBe(404);
  }
});
