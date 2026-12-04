import { expect, test, type Browser, type Page } from '@playwright/test';

test.skip(!process.env.E2E_SERVER_URL, 'set E2E_SERVER_URL to a running multiplayer server');

async function player(browser: Browser, name: string): Promise<Page> {
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  await page.addInitScript((n) => {
    if (!localStorage.getItem('chessforge.profile.v1')) localStorage.setItem('chessforge.profile.v1', JSON.stringify({ name: n, avatar: '🦊', onboarded: true }));
  }, name);
  await page.goto('/');
  return page;
}

async function sq(page: Page, name: string, flipped: boolean) {
  const box = (await page.locator('.board').first().boundingBox())!;
  let f = name.charCodeAt(0) - 97;
  let r = Number(name[1]) - 1;
  if (flipped) { f = 7 - f; r = 7 - r; }
  return { x: box.x + ((f + 0.5) * box.width) / 8, y: box.y + ((7 - r + 0.5) * box.height) / 8 };
}
async function tap(page: Page, from: string, to: string, flipped = false) {
  const a = await sq(page, from, flipped);
  await page.mouse.click(a.x, a.y);
  const b = await sq(page, to, flipped);
  await page.mouse.click(b.x, b.y);
}

test('two players: invite link, moves sync, illegal blocked, refresh resumes, resign', async ({ browser }) => {
  const alice = await player(browser, 'Alice');
  await alice.getByRole('button', { name: 'Online' }).first().click();
  await alice.getByRole('radio', { name: 'White' }).click();
  await alice.getByRole('button', { name: 'Play a friend' }).click();
  const link = await alice.getByRole('textbox', { name: 'Invite link' }).inputValue();
  expect(link).toMatch(/#\/play\/[A-Z0-9]{6}$/);

  const bob = await player(browser, 'Bob');
  await bob.goto(link.replace(/^https?:\/\/[^/]+/, ''));
  await expect(bob.locator('.player-bar.bottom')).toContainText('Bob');
  await expect(alice.getByText('Waiting for your opponent')).toBeHidden();

  await tap(alice, 'e2', 'e4');
  await expect(bob.locator('.mv').first()).toHaveText('e4');
  // Black's pieces don't move on White's turn, and illegal moves don't go through.
  await tap(bob, 'e7', 'e4', true);
  await bob.waitForTimeout(500);
  await expect(bob.locator('.mv').nth(1)).toHaveText('');
  await tap(bob, 'e7', 'e5', true);
  await expect(alice.locator('.mv').nth(1)).toHaveText('e5');

  await bob.reload();
  await expect(bob.locator('.mv').nth(1)).toHaveText('e5');
  await expect(bob.locator('.player-bar.bottom')).toContainText('Bob');

  await alice.getByRole('tab', { name: 'Chat' }).click();
  await alice.getByLabel('Chat message').fill('good luck!');
  await alice.getByRole('button', { name: 'Send' }).click();
  await bob.getByRole('tab', { name: /Chat/ }).click();
  await expect(bob.getByText('good luck!')).toBeVisible();

  await bob.getByLabel('Resign').click();
  await bob.getByRole('button', { name: 'Resign', exact: true }).last().click();
  await expect(alice.getByText('You win by resignation')).toBeVisible();
  await expect(bob.getByText('You lose by resignation')).toBeVisible();
});
