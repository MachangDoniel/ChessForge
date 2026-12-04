import { expect, test, type Page } from '@playwright/test';

async function seed(page: Page, saved?: { variantId: string; opponent: 'ai' | 'local'; fen: string; tc?: string }) {
  await page.goto('/');
  await page.evaluate((saved) => {
    localStorage.clear();
    localStorage.setItem('chessforge.profile.v1', JSON.stringify({ name: 'Tester', avatar: '🦁', onboarded: true }));
    localStorage.setItem('chessforge.seenVariants.v1', JSON.stringify(['classic', 'amazon', 'archbishop', 'chancellor']));
    if (saved) {
      localStorage.setItem('chessforge.savedGame.v1', JSON.stringify({
        config: { variantId: saved.variantId, opponent: saved.opponent, aiLevel: 1, humanColor: 0, timeControlId: saved.tc ?? 'none' },
        startFen: saved.fen, moves: [], clock: null, clockSnaps: [], takebacks: 0, savedAt: Date.now(),
      }));
    }
  }, saved);
  await page.reload();
}

async function square(page: Page, name: string, flipped = false) {
  const box = (await page.locator('.board').first().boundingBox())!;
  let f = name.charCodeAt(0) - 97;
  let r = Number(name[1]) - 1;
  if (flipped) { f = 7 - f; r = 7 - r; }
  return { x: box.x + ((f + 0.5) * box.width) / 8, y: box.y + ((7 - r + 0.5) * box.height) / 8 };
}

async function tap(page: Page, from: string, to: string) {
  const a = await square(page, from);
  await page.mouse.click(a.x, a.y);
  const b = await square(page, to);
  await page.mouse.click(b.x, b.y);
}

test('onboarding then start each mode vs AI and get a reply', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByText("Let's go").click();
  await page.getByPlaceholder('Your name').fill('Ada');
  await page.getByText('Continue').click();
  await page.getByText('Start playing').click();
  for (const id of ['classic', 'amazon', 'archbishop', 'chancellor']) {
    await page.locator(`.variant-card.v-${id}`).click();
    await page.locator('.play-btn').click();
    const ok = page.getByText("Got it, let's play!");
    if (await ok.isVisible().catch(() => false)) await ok.click();
    await tap(page, 'e2', 'e4');
    await expect(page.locator('.mv').nth(1)).toBeVisible({ timeout: 15_000 });
    await page.getByLabel('Back to home').click();
    await page.getByRole('button', { name: 'Leave', exact: true }).click();
  }
  await expect(page.locator('.continue-banner')).toBeVisible();
});

test('drag and drop, undo and redo in pass & play', async ({ page }) => {
  await seed(page, { variantId: 'chancellor', opponent: 'local', fen: 'rnbckbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBCKBNR w KQkq - 0 1' });
  await page.locator('.continue-banner').click();
  const a = await square(page, 'd1');
  const b = await square(page, 'e3');
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 8 });
  await page.mouse.up();
  await expect(page.locator('.mv').first()).toHaveText('Ce3');
  await page.getByLabel('Undo').click();
  await expect(page.locator('.mv')).toHaveCount(0);
  await page.getByLabel('Redo').click();
  await expect(page.locator('.mv').first()).toHaveText('Ce3');
});

test('illegal moves are rejected', async ({ page }) => {
  await seed(page, { variantId: 'classic', opponent: 'local', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' });
  await page.locator('.continue-banner').click();
  await tap(page, 'e2', 'e5');
  await expect(page.locator('.mv')).toHaveCount(0);
});

test('promotion dialog offers the variant pieces', async ({ page }) => {
  await seed(page, { variantId: 'amazon', opponent: 'local', fen: '7k/P7/8/5K2/8/8/8/8 w - - 0 1' });
  await page.locator('.continue-banner').click();
  await tap(page, 'a7', 'a8');
  await expect(page.locator('.promo-choice')).toHaveCount(4);
  await page.getByLabel('Promote to Amazon').click();
  await expect(page.locator('.mv').first()).toHaveText(/a8=M/);
});

test('checkmating the AI shows the reward screen and progression', async ({ page }) => {
  await seed(page, { variantId: 'archbishop', opponent: 'ai', fen: 'k7/2K5/8/8/2A5/8/8/8 w - - 0 1' });
  await page.locator('.continue-banner').click();
  await tap(page, 'c4', 'b6');
  await expect(page.getByRole('heading', { name: 'Victory!' })).toBeVisible();
  await expect(page.locator('.xp-total')).toBeVisible();
  await page.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.locator('.variant-card.v-archbishop .vc-record')).toContainText('1W');
});

test('resign and flip', async ({ page }) => {
  await seed(page, { variantId: 'classic', opponent: 'local', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' });
  await page.locator('.continue-banner').click();
  await page.getByLabel('Flip').click();
  const a = await square(page, 'e2', true);
  await page.mouse.click(a.x, a.y);
  const b = await square(page, 'e4', true);
  await page.mouse.click(b.x, b.y);
  await expect(page.locator('.mv').first()).toHaveText('e4');
  await page.getByLabel('Resign').click();
  await page.getByRole('button', { name: 'Resign' }).last().click();
  await expect(page.getByRole('heading', { name: 'White wins!' })).toBeVisible();
});

test('flag fall ends the game on time', async ({ page }) => {
  await seed(page, { variantId: 'classic', opponent: 'local', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', tc: '1+0' });
  await page.locator('.continue-banner').click();
  await page.evaluate(() => {
    const realNow = performance.now.bind(performance);
    const start = realNow();
    // Fast-forward the monotonic clock 100× to exercise timeout handling quickly.
    performance.now = () => start + (realNow() - start) * 100;
  });
  await tap(page, 'e2', 'e4');
  await expect(page.getByText('on time')).toBeVisible({ timeout: 10_000 });
});

test('pieces tab and right-click explain how a piece moves', async ({ page }) => {
  await seed(page, { variantId: 'archbishop', opponent: 'local', fen: 'rnbakbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBAKBNR w KQkq - 0 1' });
  await page.locator('.continue-banner').click();
  await page.getByRole('tab', { name: 'Pieces' }).click();
  await expect(page.locator('.pg-row', { hasText: 'Archbishop' }).locator('.mini-board')).toBeVisible();
  const d1 = await square(page, 'd1');
  await page.mouse.click(d1.x, d1.y, { button: 'right' });
  await expect(page.getByRole('heading', { name: 'Archbishop' })).toBeVisible();
  await expect(page.getByText('Jumps: can leap over pieces').last()).toBeVisible();
});

test('Pro (demo): unlock, make a piece, build a setup and play it', async ({ page }) => {
  await seed(page);
  await page.getByRole('button', { name: 'Create' }).first().click();
  // Creating needs Pro: the paywall opens instead.
  await page.getByRole('button', { name: 'New piece' }).click();
  await page.getByRole('button', { name: 'Unlock Pro (demo)' }).click();
  await expect(page.getByText('Pro is active')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'New piece' }).click();
  await page.getByPlaceholder('e.g. Dragon').fill('Dragon');
  await page.getByRole('checkbox', { name: 'Diagonals' }).check();
  await expect(page.locator('.pe-desc')).toContainText('slides diagonally');
  await page.getByRole('button', { name: 'Save piece' }).click();
  await expect(page.locator('.mini-card', { hasText: 'Dragon' })).toBeVisible();

  await page.getByRole('button', { name: 'New setup' }).click();
  await page.getByLabel('Name').fill('Dragon test');
  await page.getByRole('button', { name: 'Clear' }).click();
  await page.getByTitle('White King').click();
  await page.getByRole('button', { name: /^e1/ }).click();
  await page.getByTitle('White Dragon').click();
  await page.getByRole('button', { name: /^d1/ }).click();
  await page.getByTitle('Black King').click();
  await page.getByRole('button', { name: /^e8/ }).click();
  await page.getByRole('checkbox', { name: /Castling/ }).uncheck();
  await page.getByRole('button', { name: 'Save and play' }).click();

  await page.locator('.play-btn').click();
  const ok = page.getByText("Got it, let's play!");
  if (await ok.isVisible().catch(() => false)) await ok.click();
  await expect(page.locator('.board .piece')).toHaveCount(3);
  await expect(page.locator('.game-title b')).toHaveText('Dragon test');
});

test('a shared game link opens for anyone', async ({ page }) => {
  await seed(page);
  const def = {
    id: 'custom-shared1', name: 'Shared knights', startFen: '4k3/8/8/8/8/8/8/1N2K1N1 w - - 0 1',
    pieces: ['king', 'knight'], promotion: [], rules: {}, customPieces: [],
  };
  const b64 = btoa(JSON.stringify(def)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  await page.goto(`/#/g/${b64}`);
  await expect(page.getByText('Shared game added to My games.')).toBeVisible();
  await expect(page.locator('.setup h2')).toHaveText('Shared knights');
});

test('editing a custom game while a game of it is open does not crash the game screen', async ({ page }) => {
  await seed(page);
  const crashed = await page.evaluate(async () => {
    // App modules are loaded from the dev server by URL (a runtime path, so TypeScript doesn't resolve it).
    const load = (path: string) => import(/* @vite-ignore */ path);
    const c = await load('/src/variants/custom.ts');
    const customStore = await load('/src/state/custom.ts');
    const sess = await load('/src/state/session.ts');
    const ui = await load('/src/state/ui.ts');
    const dragon = c.buildPiece({ id: 'cp-dragon01', name: 'Dragon', letter: 'D', look: 'knight', blocks: [{ block: 'knight' }, { block: 'rook' }] });
    const def = {
      id: 'custom-edit0001', name: 'Edit test', tagline: 'x', geometry: { files: 8, ranks: 8 },
      pieces: ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn', 'cp-dragon01'],
      startFen: 'rnbdkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBDKBNR w KQkq - 0 1', promotion: ['queen', 'rook'],
      rules: { castling: true, enPassant: true, fiftyMoveRule: true, repetitionCount: 3 },
      instructions: [], customPieces: [dragon], difficulty: 'Wild',
    };
    customStore.useCustom.getState().saveVariant(def);
    sess.startGame({ variantId: def.id, opponent: 'local', aiLevel: 1, humanColor: 0, timeControlId: 'none' });
    ui.useUi.getState().go('game');
    await new Promise((r) => setTimeout(r, 300));
    ui.useUi.getState().go('create');
    // Same game id, different roster order (and the queen removed).
    customStore.useCustom.getState().saveVariant({ ...def, pieces: ['cp-dragon01', 'king', 'rook', 'bishop', 'knight', 'pawn'], promotion: ['rook'] });
    ui.useUi.getState().go('game');
    await new Promise((r) => setTimeout(r, 400));
    return !!document.querySelector('.crash-card');
  });
  expect(crashed).toBe(false);
  await tap(page, 'e2', 'e4');
  await expect(page.locator('.mv').first()).toHaveText('e4');
});
