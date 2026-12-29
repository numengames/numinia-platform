import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('a calendar file stays on this page and survives a round trip offline', async ({
  page,
  context,
}) => {
  await page.goto('/es/calendar/');
  const root = page.locator('[data-enc-grid]');
  const date = await root.locator('[data-selected-day]').getAttribute('data-day');
  expect(date).toBeTruthy();
  const stamp = date!.replaceAll('-', '');
  const buffer = Buffer.from(
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:local-test',
      `DTSTART;VALUE=DATE:${stamp}`,
      'SUMMARY:Local fixture',
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ].join('\r\n'),
  );
  await context.setOffline(true);
  try {
    await root
      .locator('[data-calendar-file]')
      .setInputFiles({ name: 'demo.ics', mimeType: 'text/calendar', buffer });
    await expect(root.locator('[data-file-id]')).toHaveCount(1);
    for (const period of ['week', 'day']) {
      await root.locator(`[data-period=${period}]`).click();
      await expect(root.locator('.cal-period-list')).toContainText('Local fixture');
      await expect(root.locator('[data-month-page]:visible')).toHaveCount(0);
    }
    const pending = page.waitForEvent('download');
    await root.locator('[data-save-file]').click();
    expect(await readFile(await (await pending).path())).toEqual(buffer);
    await root.locator('[data-close-file]').click();
    await expect(root.locator('.cal-period-list')).not.toContainText('Local fixture');
  } finally {
    await context.setOffline(false);
  }
  await page.reload();
  await expect(root.locator('[data-period=day]')).toHaveAttribute('aria-pressed', 'true');
  await expect(root.locator('[data-file-id]')).toHaveCount(0);
});
